'use client';

import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { CheckCircle2, Clock, GitFork, Loader2, PauseCircle, Sparkles, XCircle } from 'lucide-react';
import { useMemo } from 'react';

import type { NodeSnapshot, RunStatus } from '@/lib/types';

type AgentNodeData = {
  snapshot: NodeSnapshot;
  runStatus: RunStatus;
  selected: boolean;
  onSelect: (nodeId: string) => void;
  onFork: (nodeId: string) => void;
};

const TIER_STYLES: Record<string, string> = {
  fast: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  strong: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  judge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

function AgentNode({ data }: NodeProps<Node<AgentNodeData>>) {
  const { snapshot, runStatus, selected, onSelect, onFork } = data;
  const isWaitingHere = runStatus === 'waiting_approval' && snapshot.node_id === 'angle_strategist';
  const isCached = snapshot.model_used.includes('(cached)');

  const borderClass = isWaitingHere
    ? 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.28)]'
    : selected
      ? 'border-sky-400 shadow-[0_0_20px_rgba(56,189,248,0.25)]'
      : snapshot.status === 'running'
        ? 'border-sky-400/80 animate-pulse'
        : snapshot.status === 'completed'
          ? 'border-emerald-500/40'
          : 'border-slate-700/70';

  const StatusIcon = isWaitingHere
    ? PauseCircle
    : snapshot.status === 'completed'
      ? CheckCircle2
      : snapshot.status === 'running'
        ? Loader2
        : snapshot.status === 'failed'
          ? XCircle
          : Clock;

  return (
    <div
      onClick={() => onSelect(snapshot.node_id)}
      className={`w-64 rounded-2xl border bg-slate-900/90 p-3.5 backdrop-blur-md transition-all cursor-pointer ${borderClass}`}
    >
      <Handle type="target" position={Position.Left} className="!bg-sky-400 !w-2.5 !h-2.5 !border-0" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-slate-100">{snapshot.label}</span>
            {isCached ? (
              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                零成本复用
              </span>
            ) : null}
          </div>
          <p className="text-[11px] text-slate-400">{snapshot.role}</p>
        </div>
        <StatusIcon
          className={`h-4 w-4 shrink-0 ${
            isWaitingHere
              ? 'text-amber-400'
              : snapshot.status === 'completed'
                ? 'text-emerald-400'
                : snapshot.status === 'running'
                  ? 'text-sky-400 animate-spin'
                  : 'text-slate-500'
          }`}
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
        <span className={`rounded-md border px-1.5 py-0.5 font-medium uppercase ${TIER_STYLES[snapshot.tier]}`}>
          {snapshot.tier}
        </span>
        <span className="truncate text-slate-400">{snapshot.model_used || '等待路由'}</span>
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
        <span>
          ${snapshot.cost_usd.toFixed(5)} · {snapshot.latency_ms}ms
        </span>
        {snapshot.status === 'completed' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFork(snapshot.node_id);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-sky-300 hover:bg-sky-500/20 transition"
          >
            <GitFork className="h-3 w-3" />
            分叉重跑
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Sparkles className="h-3 w-3" />
            {isWaitingHere ? '待拍板' : snapshot.status}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!bg-sky-400 !w-2.5 !h-2.5 !border-0" />
    </div>
  );
}

const nodeTypes = { agentNode: AgentNode };

const POSITIONS: Record<string, { x: number; y: number }> = {
  trend_researcher: { x: 40, y: 185 },
  angle_strategist: { x: 350, y: 185 },
  copy_xhs: { x: 680, y: 15 },
  copy_wechat: { x: 680, y: 135 },
  copy_bilibili: { x: 680, y: 255 },
  visual_director: { x: 680, y: 375 },
  quality_judge: { x: 1010, y: 185 },
};

export function DagCanvas({
  nodes,
  runStatus,
  selectedNodeId,
  onSelectNode,
  onForkNode,
}: {
  nodes: NodeSnapshot[];
  runStatus: RunStatus;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onForkNode: (nodeId: string) => void;
}) {
  const rfNodes = useMemo<Node<AgentNodeData>[]>(
    () =>
      nodes.map((snap) => ({
        id: snap.node_id,
        type: 'agentNode',
        position: POSITIONS[snap.node_id] ?? { x: 0, y: 0 },
        data: {
          snapshot: snap,
          runStatus,
          selected: selectedNodeId === snap.node_id,
          onSelect: onSelectNode,
          onFork: onForkNode,
        },
      })),
    [nodes, runStatus, selectedNodeId, onSelectNode, onForkNode],
  );

  const rfEdges = useMemo<Edge[]>(() => {
    const ids = new Set(nodes.map((n) => n.node_id));
    const edges: Edge[] = [];
    if (ids.has('trend_researcher') && ids.has('angle_strategist')) {
      edges.push({
        id: 'e-trend-angle',
        source: 'trend_researcher',
        target: 'angle_strategist',
        animated: runStatus === 'running',
        style: { stroke: '#38bdf8', strokeWidth: 2 },
      });
    }
    for (const mid of ['copy_xhs', 'copy_wechat', 'copy_bilibili', 'visual_director']) {
      if (!ids.has(mid)) continue;
      if (ids.has('angle_strategist')) {
        edges.push({
          id: `e-angle-${mid}`,
          source: 'angle_strategist',
          target: mid,
          animated: runStatus === 'running',
          style: { stroke: '#818cf8', strokeWidth: 2 },
        });
      }
      if (ids.has('quality_judge')) {
        edges.push({
          id: `e-${mid}-judge`,
          source: mid,
          target: 'quality_judge',
          animated: runStatus === 'running',
          style: { stroke: '#34d399', strokeWidth: 2 },
        });
      }
    }
    return edges;
  }, [nodes, runStatus]);

  return (
    <div className="h-[490px] w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70">
      <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
        <Background color="#1e293b" gap={20} />
        <Controls className="!bg-slate-900 !border-slate-700 !text-slate-200" />
      </ReactFlow>
    </div>
  );
}
