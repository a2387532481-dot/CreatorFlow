import type { EvalRun, LiveConfig, Platform, RunDetail, RunMode, RunSummary } from './types';

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://127.0.0.1:8788';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const getLiveConfig = () => request<LiveConfig>('/api/config');

export const saveLiveConfig = (payload: {
  base_url?: string;
  api_key?: string;
  fast_model?: string;
  strong_model?: string;
  judge_model?: string;
}) => request<LiveConfig>('/api/config', { method: 'POST', body: JSON.stringify(payload) });

export const listEvals = () => request<EvalRun[]>('/api/eval');

export const runEval = (mode: RunMode) =>
  request<EvalRun>('/api/eval', { method: 'POST', body: JSON.stringify({ mode }) });

export const listRuns = () => request<RunSummary[]>('/api/runs');

export const getRun = (runId: string) => request<RunDetail>(`/api/runs/${runId}`);

export const createRun = (payload: { topic: string; platforms: Platform[]; tone: string; mode: RunMode }) =>
  request<{ run_id: string }>('/api/runs', { method: 'POST', body: JSON.stringify(payload) });

export const resumeRun = (runId: string, selectedAngleId: string, customInstruction: string) =>
  request<RunDetail>(`/api/runs/${runId}/resume`, {
    method: 'POST',
    body: JSON.stringify({ selected_angle_id: selectedAngleId, custom_instruction: customInstruction }),
  });

export const forkRun = (runId: string, fromNodeId: string, overrideInstruction: string, tone?: string) =>
  request<{ run_id: string }>(`/api/runs/${runId}/fork`, {
    method: 'POST',
    body: JSON.stringify({ from_node_id: fromNodeId, override_instruction: overrideInstruction, tone: tone || null }),
  });
