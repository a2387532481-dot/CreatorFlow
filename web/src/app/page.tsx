'use client';

import { BarChart3, Coins, Cpu, GitBranch, KeyRound, Play, Sparkles, Zap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { ConfigModal } from '@/components/ConfigModal';
import { DagCanvas } from '@/components/DagCanvas';
import { DeliverablesPanel } from '@/components/DeliverablesPanel';
import { EvalModal } from '@/components/EvalModal';
import { API_BASE, createRun, forkRun, getLiveConfig, getRun, listRuns, resumeRun } from '@/lib/api';
import type { AngleOption, LiveConfig, Platform, RunDetail, RunMode, RunSummary } from '@/lib/types';

const PLATFORMS: { key: Platform; label: string }[] = [
  { key: 'xhs', label: '小红书' },
  { key: 'wechat', label: '公众号' },
  { key: 'bilibili', label: 'B站脚本' },
];

export default function HomePage() {
  const [topic, setTopic] = useState('为什么我放弃单一模型，自己搭了个三体 AI 内容工厂？');
  const [platforms, setPlatforms] = useState<Platform[]>(['xhs', 'wechat', 'bilibili']);
  const [tone, setTone] = useState('硬核干货 + 真实踩坑');
  const [mode, setMode] = useState<RunMode>('demo');
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [activeRun, setActiveRun] = useState<RunDetail | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedAngleId, setSelectedAngleId] = useState<string>('angle_practical');
  const [customInstruction, setCustomInstruction] = useState('');
  const [forkTargetNode, setForkTargetNode] = useState<string | null>(null);
  const [forkInstruction, setForkInstruction] = useState('');
  const [forkTone, setForkTone] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [evalOpen, setEvalOpen] = useState(false);
  const [liveConfig, setLiveConfig] = useState<LiveConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRunList = useCallback(async () => {
    try {
      const data = await listRuns();
      setRuns(data);
      return data;
    } catch {
      return [];
    }
  }, []);

  const refreshActive = useCallback(async (runId: string) => {
    const detail = await getRun(runId);
    setActiveRun(detail);
    return detail;
  }, []);

  useEffect(() => {
    getLiveConfig().then(setLiveConfig).catch(() => {});
    loadRunList().then((items) => {
      if (items.length && !activeRun) {
        refreshActive(items[0].id).catch(() => {});
      }
    });
  }, [loadRunList, refreshActive, activeRun]);

  useEffect(() => {
    if (!activeRun) return;
    const es = new EventSource(`${API_BASE}/api/runs/${activeRun.id}/stream`);
    es.onmessage = () => {
      refreshActive(activeRun.id).catch(() => {});
    };
    return () => es.close();
  }, [activeRun?.id, refreshActive]);

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p],
    );
  };

  async function handleStart() {
    setBusy(true);
    setError(null);
    try {
      const { run_id } = await createRun({ topic, platforms, tone, mode });
      await loadRunList();
      await refreshActive(run_id);
      setSelectedNodeId('angle_strategist');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!activeRun) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await resumeRun(activeRun.id, selectedAngleId, customInstruction);
      setActiveRun(updated);
      await loadRunList();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmFork() {
    if (!activeRun || !forkTargetNode) return;
    setBusy(true);
    setError(null);
    try {
      const { run_id } = await forkRun(activeRun.id, forkTargetNode, forkInstruction, forkTone || undefined);
      setForkTargetNode(null);
      setForkInstruction('');
      setForkTone('');
      await loadRunList();
      await refreshActive(run_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const angleNode = activeRun?.nodes.find((n) => n.node_id === 'angle_strategist');
  const angles = ((angleNode?.output_data?.angles as AngleOption[] | undefined) ?? []);
  const selectedNode = activeRun?.nodes.find((n) => n.node_id === selectedNodeId) ?? null;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/80 px-6 py-3.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">CreatorFlow · 自媒体多 Agent 内容工厂</h1>
              <p className="text-[11px] text-slate-400">DAG 玻璃盒编排 · HITL 人工拍板 · Time-Travel 分叉重跑</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeRun ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <Coins className="h-3.5 w-3.5" />${activeRun.cost_summary.total_cost_usd.toFixed(5)}
                </span>
                <span className="text-slate-500">|</span>
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Zap className="h-3.5 w-3.5" />
                  路由省本 {activeRun.cost_summary.saved_pct}%
                </span>
                {activeRun.parent_run_id ? (
                  <>
                    <span className="text-slate-500">|</span>
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <GitBranch className="h-3.5 w-3.5" />
                      分叉自 {activeRun.parent_run_id} ({activeRun.forked_from_node})
                    </span>
                  </>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setEvalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Eval 评测台
            </button>

            <button
              type="button"
              onClick={() => setConfigOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/50"
            >
              <KeyRound className="h-3.5 w-3.5 text-sky-400" />
              {liveConfig?.configured ? 'Live 已配置' : '配置 API 密钥'}
            </button>

            <select
              value={activeRun?.id ?? ''}
              onChange={(e) => e.target.value && refreshActive(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="" disabled>
                选择历史运行记录
              </option>
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} · {r.topic.slice(0, 18)} ({r.status})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-4 p-5">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="输入创作选题..."
              className="min-w-[280px] flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
            <input
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              placeholder="语气风格"
              className="w-52 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              {PLATFORMS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => togglePlatform(p.key)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    platforms.includes(p.key)
                      ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'demo' ? 'live' : 'demo'))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300"
            >
              <Cpu className="h-3.5 w-3.5 text-emerald-400" />
              {mode === 'demo' ? 'Demo 模拟' : 'Live 实盘'}
            </button>
            <button
              type="button"
              disabled={busy || !topic.trim()}
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition"
            >
              <Play className="h-4 w-4" />
              {busy ? '调度中...' : '启动创作流'}
            </button>
          </div>
          {error ? <p className="mt-2 text-xs text-rose-400">请求错误：{error}</p> : null}
        </section>

        {activeRun?.status === 'waiting_approval' && angles.length > 0 ? (
          <section className="rounded-2xl border border-amber-400/60 bg-amber-500/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-amber-300">Human-in-the-Loop 审批卡点 · 请拍板选题角度</h2>
                <p className="text-xs text-slate-300">选择 1 个切入角度后，系统将并行拉起多平台主笔与视觉总监。</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleApprove}
                className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
              >
                {busy ? '并行生成中...' : '确认拍板并继续执行'}
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {angles.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setSelectedAngleId(a.id)}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    selectedAngleId === a.id
                      ? 'border-amber-400 bg-slate-900/95'
                      : 'border-slate-700/80 bg-slate-950/70 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-100">{a.title}</div>
                  <div className="mt-1 text-[11px] text-sky-300">Hook：{a.hook}</div>
                  <div className="mt-2 text-[11px] text-slate-400">大纲：{a.outline.join(' → ')}</div>
                </div>
              ))}
            </div>
            <input
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="可选补充指令（如：多加真实耗时数据、不要太像广告）"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            />
          </section>
        ) : null}

        {activeRun ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <DagCanvas
                nodes={activeRun.nodes}
                runStatus={activeRun.status}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
                onForkNode={(nid) => {
                  setForkTargetNode(nid);
                  setForkTone(activeRun.tone);
                }}
              />
            </div>
            <div className="lg:col-span-5 min-h-[490px]">
              <DeliverablesPanel run={activeRun} selectedNode={selectedNode} />
            </div>
          </div>
        ) : (
          <div className="flex h-80 items-center justify-center rounded-2xl border border-dashed border-slate-800 text-sm text-slate-500">
            点击右上角「启动创作流」，体验多 Agent DAG 玻璃盒编排
          </div>
        )}
      </main>

      {forkTargetNode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-sky-300">Time-Travel 分叉重跑 · 节点 {forkTargetNode}</h3>
            <p className="text-xs text-slate-400">上游已完成节点将零成本复用（cached），仅重跑该节点及其下游。</p>
            <input
              value={forkTone}
              onChange={(e) => setForkTone(e.target.value)}
              placeholder="新的语气风格（例如：情绪共鸣 / 吐槽反转）"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            />
            <textarea
              value={forkInstruction}
              onChange={(e) => setForkInstruction(e.target.value)}
              rows={3}
              placeholder="输入分叉补充指令（例如：更口语化、突出省下 50% 预算）"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForkTargetNode(null)}
                className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmFork}
                className="rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                {busy ? '分叉中...' : '确认分叉重跑'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <ConfigModal open={configOpen} onClose={() => setConfigOpen(false)} onSaved={setLiveConfig} />
      <EvalModal open={evalOpen} onClose={() => setEvalOpen(false)} mode={mode} />
    </div>
  );
}
