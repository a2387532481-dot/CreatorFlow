export type Platform = 'xhs' | 'wechat' | 'bilibili';
export type RunMode = 'demo' | 'live';
export type RunStatus = 'running' | 'waiting_approval' | 'completed' | 'failed';
export type NodeStatus = 'pending' | 'running' | 'waiting' | 'completed' | 'failed' | 'skipped';
export type ModelTier = 'fast' | 'strong' | 'judge';

export interface NodeSnapshot {
  run_id: string;
  node_id: string;
  label: string;
  role: string;
  status: NodeStatus;
  model_used: string;
  tier: ModelTier;
  input_data: Record<string, unknown>;
  output_data: Record<string, unknown>;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  latency_ms: number;
  started_at: string | null;
  finished_at: string | null;
}

export interface CostSummary {
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_cost_usd: number;
  baseline_strong_cost_usd: number;
  saved_pct: number;
  total_latency_ms: number;
}

export interface TraceEvent {
  id: number;
  run_id: string;
  node_id: string;
  event_type: string;
  message: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface RunDetail {
  id: string;
  topic: string;
  platforms: Platform[];
  tone: string;
  mode: RunMode;
  status: RunStatus;
  parent_run_id: string | null;
  forked_from_node: string | null;
  created_at: string;
  updated_at: string;
  nodes: NodeSnapshot[];
  traces: TraceEvent[];
  cost_summary: CostSummary;
}

export interface RunSummary {
  id: string;
  topic: string;
  platforms: Platform[];
  tone: string;
  mode: RunMode;
  status: RunStatus;
  parent_run_id: string | null;
  forked_from_node: string | null;
  created_at: string;
  updated_at: string;
}

export interface AngleOption {
  id: string;
  title: string;
  hook: string;
  outline: string[];
}

export interface LiveConfig {
  configured: boolean;
  base_url: string;
  api_key_preview: string;
  fast_model: string;
  strong_model: string;
  judge_model: string;
}

export interface EvalDetail {
  run_id: string;
  topic: string;
  tiered_cost_usd: number;
  all_strong_cost_usd: number;
  saved_pct: number;
  tiered_latency_ms: number;
  all_strong_latency_ms: number;
  quality_score: number;
}

export interface EvalRun {
  id: string;
  mode: string;
  topics_count: number;
  all_strong_cost_usd: number;
  tiered_cost_usd: number;
  saved_pct: number;
  all_strong_latency_ms: number;
  tiered_latency_ms: number;
  avg_quality_score: number;
  details: EvalDetail[];
  created_at: string;
}
