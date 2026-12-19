from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

Platform = Literal["xhs", "wechat", "bilibili"]
RunMode = Literal["demo", "live"]
RunStatus = Literal["running", "waiting_approval", "completed", "failed"]
NodeStatus = Literal["pending", "running", "waiting", "completed", "failed", "skipped"]
ModelTier = Literal["fast", "strong", "judge"]


class CreateRunRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=4000)
    platforms: list[Platform] = Field(default_factory=lambda: ["xhs", "wechat", "bilibili"])
    tone: str = Field(default="硬核干货 + 真实踩坑")
    mode: RunMode = Field(default="demo")


class ResumeRunRequest(BaseModel):
    selected_angle_id: str = Field(..., min_length=1)
    custom_instruction: str = Field(default="")


class ForkRunRequest(BaseModel):
    from_node_id: str = Field(..., min_length=1)
    override_instruction: str = Field(default="")
    tone: str | None = Field(default=None)


class NodeSnapshot(BaseModel):
    run_id: str
    node_id: str
    label: str
    role: str
    status: NodeStatus
    model_used: str = ""
    tier: ModelTier = "fast"
    input_data: dict[str, Any] = Field(default_factory=dict)
    output_data: dict[str, Any] = Field(default_factory=dict)
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    started_at: str | None = None
    finished_at: str | None = None


class CostSummary(BaseModel):
    total_prompt_tokens: int
    total_completion_tokens: int
    total_cost_usd: float
    baseline_strong_cost_usd: float
    saved_pct: float
    total_latency_ms: int


class TraceEvent(BaseModel):
    id: int
    run_id: str
    node_id: str
    event_type: str
    message: str
    payload: dict[str, Any] = Field(default_factory=dict)
    created_at: str


class RunDetail(BaseModel):
    id: str
    topic: str
    platforms: list[Platform]
    tone: str
    mode: RunMode
    status: RunStatus
    parent_run_id: str | None = None
    forked_from_node: str | None = None
    created_at: str
    updated_at: str
    nodes: list[NodeSnapshot]
    traces: list[TraceEvent]
    cost_summary: CostSummary
