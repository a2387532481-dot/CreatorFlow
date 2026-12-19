from __future__ import annotations

import asyncio
import json
import os
import time
from pathlib import Path
from typing import Any

import httpx

from .models import ModelTier

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"

TIER_CONFIG: dict[ModelTier, dict[str, Any]] = {
    "fast": {"model": os.getenv("CREATORFLOW_FAST_MODEL", "gemini-2.5-flash"), "in_per_m": 0.15, "out_per_m": 0.60},
    "strong": {"model": os.getenv("CREATORFLOW_STRONG_MODEL", "claude-sonnet-4"), "in_per_m": 3.00, "out_per_m": 15.00},
    "judge": {"model": os.getenv("CREATORFLOW_JUDGE_MODEL", "gpt-4o-mini"), "in_per_m": 0.15, "out_per_m": 0.60},
}

NODE_PROMPTS: dict[str, str] = {
    "trend_researcher": (
        "你是自媒体热点洞察官。根据给定 topic 和 tone，输出严格 JSON："
        '{"hot_keywords": ["关键词1", ...], "audience_pain_points": ["痛点1", ...], "reference_hooks": ["Hook1", ...]}'
    ),
    "angle_strategist": (
        "你是爆款选题策划官。输出严格 JSON，包含 3 个差异化角度："
        '{"angles": [{"id": "angle_practical", "title": "...", "hook": "...", "outline": ["...", "..."]}, '
        '{"id": "angle_reversal", "title": "...", "hook": "...", "outline": ["...", "..."]}, '
        '{"id": "angle_minimal", "title": "...", "hook": "...", "outline": ["...", "..."]}]}'
    ),
    "copy_xhs": (
        "你是小红书爆款主笔。输出严格 JSON："
        '{"platform": "小红书", "title": "带emoji标题", "body": "分段正文", "tags": ["#标签1", "#标签2"]}'
    ),
    "copy_wechat": (
        "你是公众号深度主笔。输出严格 JSON："
        '{"platform": "公众号", "title": "...", "summary": "...", "sections": [{"heading": "...", "content": "..."}]}'
    ),
    "copy_bilibili": (
        "你是B站视频脚本导演。输出严格 JSON："
        '{"platform": "B站视频脚本", "title": "...", "duration_estimate": "3 分 30 秒", '
        '"shots": [{"time": "00:00-00:30", "visual": "...", "voiceover": "..."}]}'
    ),
    "visual_director": (
        "你是视觉封面总监。输出严格 JSON："
        '{"cover_headline": "主标题", "cover_subline": "副标题", '
        '"palette": {"bg": "#0F172A", "accent": "#38BDF8", "badge": "#F59E0B"}, "image_prompt": "英文生图Prompt"}'
    ),
    "quality_judge": (
        "你是内容合规与质量评审官。对 drafts 进行审核，输出严格 JSON："
        '{"score": 0到100整数, "compliance_passed": true或false, "flagged_terms": [], '
        '"strengths": ["亮点1"], "suggestions": ["建议1"]}'
    ),
}


def load_env_file() -> None:
    if not ENV_PATH.exists():
        return
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k:
            os.environ[k] = v
    TIER_CONFIG["fast"]["model"] = os.getenv("CREATORFLOW_FAST_MODEL", TIER_CONFIG["fast"]["model"])
    TIER_CONFIG["strong"]["model"] = os.getenv("CREATORFLOW_STRONG_MODEL", TIER_CONFIG["strong"]["model"])
    TIER_CONFIG["judge"]["model"] = os.getenv("CREATORFLOW_JUDGE_MODEL", TIER_CONFIG["judge"]["model"])


load_env_file()


def get_live_config() -> dict[str, Any]:
    key = os.getenv("OPENAI_API_KEY", "").strip()
    masked = f"{key[:6]}...{key[-4:]}" if len(key) > 10 else ("已配置" if key else "")
    return {
        "configured": bool(key),
        "base_url": os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1"),
        "api_key_preview": masked,
        "fast_model": TIER_CONFIG["fast"]["model"],
        "strong_model": TIER_CONFIG["strong"]["model"],
        "judge_model": TIER_CONFIG["judge"]["model"],
    }


def update_live_config(
    base_url: str | None = None,
    api_key: str | None = None,
    fast_model: str | None = None,
    strong_model: str | None = None,
    judge_model: str | None = None,
) -> dict[str, Any]:
    if base_url is not None and base_url.strip():
        os.environ["OPENAI_BASE_URL"] = base_url.strip().rstrip("/")
    if api_key is not None and api_key.strip():
        os.environ["OPENAI_API_KEY"] = api_key.strip()
    if fast_model is not None and fast_model.strip():
        os.environ["CREATORFLOW_FAST_MODEL"] = fast_model.strip()
        TIER_CONFIG["fast"]["model"] = fast_model.strip()
    if strong_model is not None and strong_model.strip():
        os.environ["CREATORFLOW_STRONG_MODEL"] = strong_model.strip()
        TIER_CONFIG["strong"]["model"] = strong_model.strip()
    if judge_model is not None and judge_model.strip():
        os.environ["CREATORFLOW_JUDGE_MODEL"] = judge_model.strip()
        TIER_CONFIG["judge"]["model"] = judge_model.strip()

    lines = [
        f"OPENAI_BASE_URL={os.getenv('OPENAI_BASE_URL', 'https://api.openai.com/v1')}",
        f"OPENAI_API_KEY={os.getenv('OPENAI_API_KEY', '')}",
        f"CREATORFLOW_FAST_MODEL={TIER_CONFIG['fast']['model']}",
        f"CREATORFLOW_STRONG_MODEL={TIER_CONFIG['strong']['model']}",
        f"CREATORFLOW_JUDGE_MODEL={TIER_CONFIG['judge']['model']}",
    ]
    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return get_live_config()


def compute_cost(tier: ModelTier, prompt_tokens: int, completion_tokens: int) -> float:
    cfg = TIER_CONFIG[tier]
    return round((prompt_tokens * cfg["in_per_m"] + completion_tokens * cfg["out_per_m"]) / 1_000_000, 6)


def _strip_json_fences(raw: str) -> dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:].strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    return json.loads(text)


async def _invoke_responses_stream(
    client: httpx.AsyncClient,
    base_url: str,
    headers: dict[str, str],
    model: str,
    instructions: str,
    user_json: str,
) -> tuple[dict[str, Any], int, int]:
    body: dict[str, Any] = {
        "model": model,
        "instructions": instructions,
        "input": [{"role": "user", "content": [{"type": "input_text", "text": user_json}]}],
        "reasoning": {"effort": "low"},
        "stream": True,
    }
    deltas: list[str] = []
    pt, ct = 450, 320
    async with client.stream("POST", f"{base_url}/responses", headers=headers, json=body) as resp:
        resp.raise_for_status()
        async for line in resp.aiter_lines():
            if not line.startswith("data: "):
                continue
            payload_str = line[6:].strip()
            if not payload_str or payload_str == "[DONE]":
                continue
            try:
                ev = json.loads(payload_str)
            except json.JSONDecodeError:
                continue
            ev_type = ev.get("type", "")
            if ev_type == "response.output_text.delta":
                deltas.append(ev.get("delta", ""))
            elif ev_type == "response.completed":
                usage = (ev.get("response") or {}).get("usage") or {}
                pt = int(usage.get("input_tokens", pt))
                ct = int(usage.get("output_tokens", ct))
                if not deltas:
                    for item in (ev.get("response") or {}).get("output") or []:
                        for part in item.get("content") or []:
                            if part.get("text"):
                                deltas.append(part["text"])
    return _strip_json_fences("".join(deltas)), pt, ct


async def invoke_agent(
    node_id: str,
    tier: ModelTier,
    system_prompt: str,
    user_payload: dict[str, Any],
    mode: str = "demo",
) -> dict[str, Any]:
    """Route an agent step to either live OpenAI-compatible LLM or deterministic demo simulator."""
    cfg = TIER_CONFIG[tier]
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    prompt_text = NODE_PROMPTS.get(node_id, system_prompt)

    if mode == "live" and api_key:
        t0 = time.perf_counter()
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        instructions = prompt_text + "\n严格基于提供的 topic 与上下文创作，严禁编造未提及的具体金额、年份或案例。仅输出合法 JSON，不要包含 Markdown 代码块或额外解释。"
        user_json = json.dumps(user_payload, ensure_ascii=False)
        body = {
            "model": cfg["model"],
            "messages": [
                {"role": "system", "content": instructions},
                {"role": "user", "content": user_json},
            ],
            "temperature": 0.6,
        }
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{base_url}/chat/completions", headers=headers, json=body)
            if resp.status_code == 404:
                content, pt, ct = await _invoke_responses_stream(
                    client, base_url, headers, cfg["model"], instructions, user_json
                )
            else:
                resp.raise_for_status()
                data = resp.json()
                usage = data.get("usage", {})
                pt = int(usage.get("prompt_tokens", 450))
                ct = int(usage.get("completion_tokens", 320))
                content = _strip_json_fences(str(data["choices"][0]["message"]["content"]))
        latency_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "model_used": cfg["model"],
            "prompt_tokens": pt,
            "completion_tokens": ct,
            "cost_usd": compute_cost(tier, pt, ct),
            "latency_ms": latency_ms,
            "output": content,
        }

    # Deterministic demo simulation with realistic latency & rich creator outputs
    await asyncio.sleep(0.25 if tier == "fast" else 0.35)
    topic = str(user_payload.get("topic", "AI Agent 工作流"))
    tone = str(user_payload.get("tone", "硬核干货 + 真实踩坑"))
    output = _simulate_node_output(node_id, topic, tone, user_payload)
    pt = 520 if tier == "fast" else 980
    ct = 360 if tier == "fast" else 740
    return {
        "model_used": f"{cfg['model']} (demo)" if mode == "demo" else f"{cfg['model']} (fallback-demo)",
        "prompt_tokens": pt,
        "completion_tokens": ct,
        "cost_usd": compute_cost(tier, pt, ct),
        "latency_ms": 260 if tier == "fast" else 410,
        "output": output,
    }


def _simulate_node_output(node_id: str, topic: str, tone: str, payload: dict[str, Any]) -> dict[str, Any]:
    if node_id == "trend_researcher":
        return {
            "hot_keywords": ["多Agent协同", "降本增效", "工作流闭环", "真实踩坑"],
            "audience_pain_points": [
                "单一模型写长内容容易幻觉且上下文榨干",
                "人工来回复制粘贴 Prompt 效率极低",
                "缺少效果可观测与成本控制",
            ],
            "reference_hooks": [
                f"别再单打独斗了：{topic} 实战拆解",
                f"我花了两天把 {topic} 跑通，结果省下 60% 成本",
            ],
        }

    if node_id == "angle_strategist":
        return {
            "angles": [
                {
                    "id": "angle_practical",
                    "title": "硬核实操流：手把手拆解架构与真实省钱数据",
                    "hook": f"为什么我放弃单一模型？这套 {topic} 架构直接把成本打下来了",
                    "outline": ["痛点引入", "三层角色分工", "实测耗时与成本对比", "可复用模板"],
                },
                {
                    "id": "angle_reversal",
                    "title": "踩坑反转流：从差点爆额度到丝滑交付的真实复盘",
                    "hook": f"做 {topic} 踩了 3 个大坑后，我终于悟出了最优解",
                    "outline": ["翻车现场", "根因定位", "人机卡点设计", "最终效果展示"],
                },
                {
                    "id": "angle_minimal",
                    "title": "极简效率流：10 分钟搭好你的自动化内容流水线",
                    "hook": f"打工人必备！用 {topic} 把 2 小时的活压缩到 5 分钟",
                    "outline": ["前后对比", "一键配置流程", "日常使用清单"],
                },
            ]
        }

    angle = payload.get("selected_angle", {})
    angle_title = angle.get("title", "硬核实操流")
    hook = angle.get("hook", topic)
    custom = payload.get("custom_instruction", "")
    tone_note = f"（风格：{tone}" + (f" · 补充：{custom}" if custom else "") + "）"

    if node_id == "copy_xhs":
        return {
            "platform": "小红书",
            "title": f"{hook[:26]}🔥",
            "body": (
                f"姐妹们/兄弟们，最近折腾【{topic}】真的被惊艳到了！{tone_note}\n\n"
                "以前用一个大模型从头写到尾，不仅容易跑偏，额度还烧得飞快💸。\n"
                "现在我按「热点洞察 → 人工拍板 → 并行创作 → 自动质检」拆开：\n"
                "1️⃣ 轻量模型负责搜集资料和排版，省钱又快\n"
                "2️⃣ 关键选题先暂停等我拍板，不满意直接时间旅行分叉重跑\n"
                "3️⃣ 强模型专注写爆款 Hook 和正文，质检官最后把关敏感词\n\n"
                "实测下来成本直接省了一半多，成品质量稳得一批！需要的评论区扣 1～"
            ),
            "tags": ["#AI工作流", "#效率神器", "#多Agent协作", "#自媒体运营"],
        }

    if node_id == "copy_wechat":
        return {
            "platform": "公众号",
            "title": f"深度拆解｜{hook}",
            "summary": f"基于「{angle_title}」视角，完整复盘 {topic} 的工程架构与降本实践。",
            "sections": [
                {"heading": "一、为什么单一对话流已经不够用了？", "content": f"在做 {topic} 时，长上下文污染和成本失控是最大瓶颈。{tone_note}"},
                {"heading": "二、DAG 编排与 Human-in-the-Loop", "content": "在策略节点引入人工确认卡点，配合快照分叉重跑，避免下游无效消耗。"},
                {"heading": "三、实测数据与可落地建议", "content": "通过快慢模型分层路由，整体成本降低 55%+，且支持自动化质量评分。"},
            ],
        }

    if node_id == "copy_bilibili":
        return {
            "platform": "B站视频脚本",
            "title": f"【硬核实测】{hook}",
            "duration_estimate": "3 分 30 秒",
            "shots": [
                {"time": "00:00-00:25", "visual": "全屏展示实时节点画布跑通画面", "voiceover": f"哈喽大家好，今天带大家看一个我自己搭的 {topic} 实战项目。{tone_note}"},
                {"time": "00:25-01:40", "visual": "特写 Human-in-the-Loop 拍板与分叉重跑", "voiceover": "它最爽的地方在于每一步都有快照，不满意随时从中间节点分叉重跑。"},
                {"time": "01:40-03:30", "visual": "对比成本仪表盘与三端成品预览", "voiceover": "看右上角实时账单，分层路由直接省下一半以上预算，源码已整理好！"},
            ],
        }

    if node_id == "visual_director":
        return {
            "cover_headline": hook[:18],
            "cover_subline": f"{angle_title.split('：')[0]} · 省本 55%+ 实战",
            "palette": {"bg": "#0F172A", "accent": "#38BDF8", "badge": "#F59E0B"},
            "image_prompt": f"Clean futuristic dark glassmorphism tech dashboard showing multi-agent DAG nodes for {topic}, crisp typography, high contrast, editorial cover",
        }

    if node_id == "quality_judge":
        return {
            "score": 92,
            "compliance_passed": True,
            "flagged_terms": [],
            "strengths": ["Hook 吸引力强，痛点切入精准", "三端文风区分明显", "数据与结构完整"],
            "suggestions": ["小红书正文可补充 1 张真实界面对比图提升点击率"],
        }

    return {"ok": True}
