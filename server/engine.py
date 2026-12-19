from __future__ import annotations

import asyncio
import json
import uuid
from typing import Any

from .db import Store, utc_now
from .models import ModelTier, NodeSnapshot, Platform
from .router import invoke_agent

NODE_META: dict[str, tuple[str, str, ModelTier]] = {
    "trend_researcher": ("热点洞察官", "Trend Researcher", "fast"),
    "angle_strategist": ("爆款选题官", "Angle Strategist", "strong"),
    "copy_xhs": ("小红书主笔", "Xiaohongshu Writer", "strong"),
    "copy_wechat": ("公众号主笔", "WeChat Writer", "strong"),
    "copy_bilibili": ("B站脚本导演", "Bilibili Scriptwriter", "strong"),
    "visual_director": ("视觉封面总监", "Visual Director", "fast"),
    "quality_judge": ("合规与质量官", "Quality Judge", "judge"),
}

STAGE_ORDER: list[list[str]] = [
    ["trend_researcher"],
    ["angle_strategist"],
    ["copy_xhs", "copy_wechat", "copy_bilibili", "visual_director"],
    ["quality_judge"],
]


def _stage_index(node_id: str) -> int:
    for idx, group in enumerate(STAGE_ORDER):
        if node_id in group:
            return idx
    raise ValueError(f"Unknown node_id: {node_id}")


def _active_nodes(platforms: list[Platform]) -> set[str]:
    nodes = {"trend_researcher", "angle_strategist", "visual_director", "quality_judge"}
    for p in platforms:
        nodes.add(f"copy_{p}")
    return nodes


class EventBus:
    """Per-run SSE subscriber manager."""

    def __init__(self) -> None:
        self._subs: dict[str, list[asyncio.Queue[dict[str, Any]]]] = {}

    def subscribe(self, run_id: str) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._subs.setdefault(run_id, []).append(q)
        return q

    def unsubscribe(self, run_id: str, q: asyncio.Queue[dict[str, Any]]) -> None:
        subs = self._subs.get(run_id, [])
        if q in subs:
            subs.remove(q)

    async def publish(self, run_id: str, event: dict[str, Any]) -> None:
        for q in list(self._subs.get(run_id, [])):
            await q.put(event)


class DagEngine:
    """Interruptible, parallel, and forkable multi-agent DAG engine."""

    def __init__(self, store: Store) -> None:
        self.store = store
        self.bus = EventBus()

    async def _emit(self, run_id: str, node_id: str, event_type: str, message: str, payload: dict[str, Any] | None = None) -> None:
        trace = self.store.add_trace(run_id, node_id, event_type, message, payload)
        await self.bus.publish(run_id, {"type": event_type, "trace": trace.model_dump()})

    def _init_pending_nodes(self, run_id: str, platforms: list[Platform]) -> None:
        active = _active_nodes(platforms)
        for group in STAGE_ORDER:
            for nid in group:
                if nid not in active:
                    continue
                label, role, tier = NODE_META[nid]
                self.store.upsert_node(
                    NodeSnapshot(run_id=run_id, node_id=nid, label=label, role=role, status="pending", tier=tier)
                )

    async def _run_node(self, run_id: str, node_id: str, input_data: dict[str, Any], mode: str) -> dict[str, Any]:
        label, role, tier = NODE_META[node_id]
        started = utc_now()
        self.store.upsert_node(
            NodeSnapshot(
                run_id=run_id,
                node_id=node_id,
                label=label,
                role=role,
                status="running",
                tier=tier,
                input_data=input_data,
                started_at=started,
            )
        )
        await self._emit(run_id, node_id, "node_started", f"{label} 开始执行 ({tier} 路由)")
        res = await invoke_agent(node_id, tier, f"You are {role} ({label}).", input_data, mode=mode)
        finished = utc_now()
        self.store.upsert_node(
            NodeSnapshot(
                run_id=run_id,
                node_id=node_id,
                label=label,
                role=role,
                status="completed",
                model_used=res["model_used"],
                tier=tier,
                input_data=input_data,
                output_data=res["output"],
                prompt_tokens=res["prompt_tokens"],
                completion_tokens=res["completion_tokens"],
                cost_usd=res["cost_usd"],
                latency_ms=res["latency_ms"],
                started_at=started,
                finished_at=finished,
            )
        )
        await self._emit(
            run_id,
            node_id,
            "node_completed",
            f"{label} 完成 ({res['model_used']}, {res['latency_ms']}ms)",
            {"cost_usd": res["cost_usd"], "latency_ms": res["latency_ms"]},
        )
        return res["output"]

    async def start_run(self, topic: str, platforms: list[Platform], tone: str, mode: str) -> str:
        run_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
        self.store.create_run(run_id, topic, list(platforms), tone, mode)
        self._init_pending_nodes(run_id, platforms)
        await self._execute_until_approval(run_id, start_stage=0)
        return run_id

    async def _execute_until_approval(self, run_id: str, start_stage: int, override_instruction: str = "") -> None:
        run = self.store.get_run(run_id)
        if not run:
            raise ValueError(f"Run not found: {run_id}")
        nodes_by_id = {n.node_id: n for n in run.nodes}
        try:
            if start_stage <= 0:
                trend_out = await self._run_node(
                    run_id,
                    "trend_researcher",
                    {"topic": run.topic, "tone": run.tone, "override": override_instruction},
                    run.mode,
                )
            else:
                trend_out = nodes_by_id["trend_researcher"].output_data

            if start_stage <= 1:
                await self._run_node(
                    run_id,
                    "angle_strategist",
                    {"topic": run.topic, "tone": run.tone, "trend": trend_out, "override": override_instruction},
                    run.mode,
                )

            self.store.update_run_status(run_id, "waiting_approval")
            await self._emit(run_id, "angle_strategist", "waiting_approval", "等待创作者拍板选题角度")
        except Exception as exc:
            self.store.update_run_status(run_id, "failed")
            await self._emit(run_id, "engine", "run_failed", str(exc))
            raise

    async def resume_run(self, run_id: str, selected_angle_id: str, custom_instruction: str = "") -> None:
        run = self.store.get_run(run_id)
        if not run:
            raise ValueError(f"Run not found: {run_id}")
        angle_node = next((n for n in run.nodes if n.node_id == "angle_strategist"), None)
        if not angle_node or not angle_node.output_data.get("angles"):
            raise ValueError("Angle strategist output not ready")

        angles = angle_node.output_data["angles"]
        chosen = next((a for a in angles if a.get("id") == selected_angle_id), angles[0])
        self.store.update_run_status(run_id, "running")
        await self._emit(run_id, "angle_strategist", "approved", f"已拍板角度：{chosen.get('title')}", {"selected_angle_id": chosen.get("id")})
        await self._execute_downstream(run_id, chosen, custom_instruction, start_from_node=None)

    async def _execute_downstream(
        self,
        run_id: str,
        chosen_angle: dict[str, Any],
        custom_instruction: str,
        start_from_node: str | None,
    ) -> None:
        run = self.store.get_run(run_id)
        if not run:
            raise ValueError(f"Run not found: {run_id}")
        active = _active_nodes(run.platforms)
        nodes_by_id = {n.node_id: n for n in run.nodes}

        try:
            stage3_targets = [nid for nid in STAGE_ORDER[2] if nid in active]
            if start_from_node and start_from_node in stage3_targets:
                stage3_to_run = [start_from_node]
            elif start_from_node == "quality_judge":
                stage3_to_run = []
            else:
                stage3_to_run = stage3_targets

            base_payload = {
                "topic": run.topic,
                "tone": run.tone,
                "selected_angle": chosen_angle,
                "custom_instruction": custom_instruction,
            }

            if stage3_to_run:
                await asyncio.gather(*(self._run_node(run_id, nid, base_payload, run.mode) for nid in stage3_to_run))

            refreshed = self.store.get_run(run_id)
            assert refreshed is not None
            drafts = {
                n.node_id: n.output_data
                for n in refreshed.nodes
                if n.node_id in stage3_targets
            }
            await self._run_node(
                run_id,
                "quality_judge",
                {"topic": run.topic, "tone": run.tone, "drafts": drafts, "custom_instruction": custom_instruction},
                run.mode,
            )
            self.store.update_run_status(run_id, "completed")
            await self._emit(run_id, "quality_judge", "run_completed", "全链路创作与质检已完成")
        except Exception as exc:
            self.store.update_run_status(run_id, "failed")
            await self._emit(run_id, "engine", "run_failed", str(exc))
            raise

    async def fork_run(
        self,
        source_run_id: str,
        from_node_id: str,
        override_instruction: str = "",
        tone: str | None = None,
    ) -> str:
        src = self.store.get_run(source_run_id)
        if not src:
            raise ValueError(f"Source run not found: {source_run_id}")
        target_stage = _stage_index(from_node_id)
        new_run_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
        new_tone = tone or src.tone
        self.store.create_run(
            new_run_id,
            src.topic,
            list(src.platforms),
            new_tone,
            src.mode,
            parent_run_id=source_run_id,
            forked_from_node=from_node_id,
        )
        self._init_pending_nodes(new_run_id, src.platforms)

        # Clone completed upstream snapshots with zero extra token cost
        for node in src.nodes:
            n_stage = _stage_index(node.node_id)
            should_reuse = n_stage < target_stage or (
                n_stage == target_stage and node.node_id != from_node_id and node.status == "completed"
            )
            if should_reuse and node.status == "completed":
                self.store.upsert_node(
                    NodeSnapshot(
                        run_id=new_run_id,
                        node_id=node.node_id,
                        label=node.label,
                        role=node.role,
                        status="completed",
                        model_used=f"{node.model_used} (cached)" if node.model_used else "cached",
                        tier=node.tier,
                        input_data=node.input_data,
                        output_data=node.output_data,
                        prompt_tokens=0,
                        completion_tokens=0,
                        cost_usd=0.0,
                        latency_ms=0,
                        started_at=node.started_at,
                        finished_at=node.finished_at,
                    )
                )

        await self._emit(
            new_run_id,
            from_node_id,
            "fork_started",
            f"从 {source_run_id} 的节点 {from_node_id} 分叉重跑（上游节点零成本复用）",
            {"parent_run_id": source_run_id, "from_node_id": from_node_id},
        )

        if target_stage <= 1:
            await self._execute_until_approval(new_run_id, start_stage=target_stage, override_instruction=override_instruction)
        else:
            # Reuse angle from source run's stage-3 inputs or first angle
            src_stage3 = next((n for n in src.nodes if _stage_index(n.node_id) == 2 and n.input_data.get("selected_angle")), None)
            if src_stage3:
                chosen = src_stage3.input_data["selected_angle"]
            else:
                angle_node = next((n for n in src.nodes if n.node_id == "angle_strategist"), None)
                angles = (angle_node.output_data.get("angles") if angle_node else []) or []
                chosen = angles[0] if angles else {"id": "default", "title": src.topic, "hook": src.topic}
            await self._execute_downstream(new_run_id, chosen, override_instruction, start_from_node=from_node_id)

        return new_run_id
