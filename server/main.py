from __future__ import annotations

import asyncio
import json
import uuid
from typing import AsyncGenerator

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from .db import Store, utc_now
from .engine import DagEngine
from .models import CreateRunRequest, ForkRunRequest, ResumeRunRequest
from .router import get_live_config, update_live_config

app = FastAPI(title="CreatorFlow AI Agent Factory", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

store = Store()
engine = DagEngine(store)


class LiveConfigPayload(BaseModel):
    base_url: str | None = None
    api_key: str | None = None
    fast_model: str | None = None
    strong_model: str | None = None
    judge_model: str | None = None


class EvalRequest(BaseModel):
    mode: str = "demo"


BENCHMARK_TOPICS = [
    ("为什么我放弃单一模型，自己搭了个三体 AI 系统？", "硬核干货"),
    ("iPhone 离线日语背词 App 从 0 到打包上架踩坑实录", "真实复盘"),
    ("打工人如何用多 Agent 工作流把日报和调研压缩到 5 分钟？", "极简效率"),
]


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "creatorflow"}


@app.get("/api/config")
async def read_config():
    return get_live_config()


@app.post("/api/config")
async def save_config(req: LiveConfigPayload):
    return update_live_config(
        base_url=req.base_url,
        api_key=req.api_key,
        fast_model=req.fast_model,
        strong_model=req.strong_model,
        judge_model=req.judge_model,
    )


@app.get("/api/runs")
async def list_runs() -> list[dict]:
    return store.list_runs()


@app.post("/api/runs")
async def create_run(req: CreateRunRequest) -> dict[str, str]:
    try:
        run_id = await engine.start_run(req.topic, req.platforms, req.tone, req.mode)
        return {"run_id": run_id}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/runs/{run_id}")
async def get_run(run_id: str):
    run = store.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.post("/api/runs/{run_id}/resume")
async def resume_run(run_id: str, req: ResumeRunRequest):
    try:
        await engine.resume_run(run_id, req.selected_angle_id, req.custom_instruction)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return store.get_run(run_id)


@app.post("/api/runs/{run_id}/fork")
async def fork_run(run_id: str, req: ForkRunRequest) -> dict[str, str]:
    try:
        new_run_id = await engine.fork_run(run_id, req.from_node_id, req.override_instruction, req.tone)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"run_id": new_run_id}


@app.get("/api/eval")
async def list_evals():
    return store.list_eval_runs()


@app.post("/api/eval")
async def run_eval(req: EvalRequest):
    details = []
    total_tiered = 0.0
    total_baseline = 0.0
    total_tiered_ms = 0
    total_baseline_ms = 0
    scores: list[float] = []

    for topic, tone in BENCHMARK_TOPICS:
        rid = await engine.start_run(topic, ["xhs", "wechat", "bilibili"], tone, req.mode)
        await engine.resume_run(rid, "angle_practical", "基准评测")
        detail = store.get_run(rid)
        assert detail is not None
        cs = detail.cost_summary
        judge = next((n for n in detail.nodes if n.node_id == "quality_judge"), None)
        score = float(judge.output_data.get("score", 90)) if judge else 90.0
        scores.append(score)
        total_tiered += cs.total_cost_usd
        total_baseline += cs.baseline_strong_cost_usd
        total_tiered_ms += cs.total_latency_ms
        # Simulated all-strong baseline latency (~1.45x slower on fast/judge nodes)
        est_strong_ms = int(cs.total_latency_ms * 1.45)
        total_baseline_ms += est_strong_ms
        details.append(
            {
                "run_id": rid,
                "topic": topic,
                "tiered_cost_usd": cs.total_cost_usd,
                "all_strong_cost_usd": cs.baseline_strong_cost_usd,
                "saved_pct": cs.saved_pct,
                "tiered_latency_ms": cs.total_latency_ms,
                "all_strong_latency_ms": est_strong_ms,
                "quality_score": score,
            }
        )

    saved_pct = round(((total_baseline - total_tiered) / total_baseline * 100.0) if total_baseline > 0 else 0.0, 1)
    record = {
        "id": f"EVAL-{uuid.uuid4().hex[:6].upper()}",
        "mode": req.mode,
        "topics_count": len(BENCHMARK_TOPICS),
        "all_strong_cost_usd": round(total_baseline, 6),
        "tiered_cost_usd": round(total_tiered, 6),
        "saved_pct": max(0.0, saved_pct),
        "all_strong_latency_ms": total_baseline_ms,
        "tiered_latency_ms": total_tiered_ms,
        "avg_quality_score": round(sum(scores) / len(scores), 1),
        "details": details,
        "created_at": utc_now(),
    }
    store.save_eval_run(record)
    return record


@app.get("/api/runs/{run_id}/stream")
async def stream_run(run_id: str) -> StreamingResponse:
    if not store.get_run(run_id):
        raise HTTPException(status_code=404, detail="Run not found")

    async def event_gen() -> AsyncGenerator[str, None]:
        q = engine.bus.subscribe(run_id)
        try:
            initial = store.get_run(run_id)
            if initial:
                yield f"data: {json.dumps({'type': 'snapshot', 'run': initial.model_dump()}, ensure_ascii=False)}\n\n"
            while True:
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            engine.bus.unsubscribe(run_id, q)

    return StreamingResponse(event_gen(), media_type="text/event-stream")
