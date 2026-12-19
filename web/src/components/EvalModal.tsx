'use client';

import { BarChart3, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { listEvals, runEval } from '@/lib/api';
import type { EvalRun, RunMode } from '@/lib/types';

export function EvalModal({ open, onClose, mode }: { open: boolean; onClose: () => void; mode: RunMode }) {
  const [evals, setEvals] = useState<EvalRun[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open) return;
    listEvals().then(setEvals).catch(() => {});
  }, [open]);

  if (!open) return null;

  const latest = evals[0] ?? null;

  async function handleRunEval() {
    setRunning(true);
    try {
      const created = await runEval(mode);
      setEvals((prev) => [created, ...prev]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            Eval 评测台 ·「全量强模型」vs「分层路由」A/B 基准对比
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={handleRunEval}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? '评测运行中...' : `运行 3 题基准评测 (${mode})`}
            </button>
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-200">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {latest ? (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="text-[11px] text-slate-400">全量强模型基线成本</div>
                <div className="mt-1 text-lg font-bold text-slate-200">${latest.all_strong_cost_usd.toFixed(4)}</div>
              </div>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="text-[11px] text-emerald-300">分层路由实际成本</div>
                <div className="mt-1 text-lg font-bold text-emerald-400">${latest.tiered_cost_usd.toFixed(4)}</div>
              </div>
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
                <div className="text-[11px] text-sky-300">成本降低比例</div>
                <div className="mt-1 text-lg font-bold text-sky-400">-{latest.saved_pct}%</div>
              </div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <div className="text-[11px] text-amber-300">平均质检评分</div>
                <div className="mt-1 text-lg font-bold text-amber-400">{latest.avg_quality_score} / 100</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">各基准选题明细（{latest.id}）</div>
              {latest.details.map((d) => (
                <div key={d.run_id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-200">{d.topic}</div>
                    <div className="text-[11px] text-slate-400">
                      Run: {d.run_id} · 耗时 {d.tiered_latency_ms}ms（基线 {d.all_strong_latency_ms}ms）
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-400 font-semibold">${d.tiered_cost_usd.toFixed(5)} (-{d.saved_pct}%)</span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300 font-semibold">{d.quality_score} 分</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-400">
            点击右上角「运行 3 题基准评测」，自动量化对比分层路由与全量强模型的成本和质量。
          </div>
        )}
      </div>
    </div>
  );
}
