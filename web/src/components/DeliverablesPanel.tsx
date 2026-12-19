'use client';

import { Check, Copy, FileText, Film, Lightbulb, Palette, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { useState } from 'react';

import type { AngleOption, NodeSnapshot, RunDetail } from '@/lib/types';

type TabKey = 'ideas' | 'xhs' | 'wechat' | 'bilibili' | 'visual' | 'judge' | 'trace';

const TABS: { key: TabKey; label: string; icon: typeof Sparkles }[] = [
  { key: 'ideas', label: '创作思路', icon: Lightbulb },
  { key: 'xhs', label: '小红书', icon: Sparkles },
  { key: 'wechat', label: '公众号', icon: FileText },
  { key: 'bilibili', label: 'B站脚本', icon: Film },
  { key: 'visual', label: '视觉封面', icon: Palette },
  { key: 'judge', label: '质检报告', icon: ShieldCheck },
  { key: 'trace', label: 'Trace & 节点', icon: Terminal },
];

export function DeliverablesPanel({
  run,
  selectedNode,
}: {
  run: RunDetail;
  selectedNode: NodeSnapshot | null;
}) {
  const [tab, setTab] = useState<TabKey>('xhs');
  const [copied, setCopied] = useState(false);

  const byId = Object.fromEntries(run.nodes.map((n) => [n.node_id, n]));
  const trend = byId.trend_researcher?.output_data as {
    hot_keywords?: string[];
    audience_pain_points?: string[];
    reference_hooks?: string[];
  } | undefined;
  const strategist = byId.angle_strategist?.output_data as { angles?: AngleOption[] } | undefined;
  const xhs = byId.copy_xhs?.output_data as { title?: string; body?: string; tags?: string[] } | undefined;
  const wechat = byId.copy_wechat?.output_data as {
    title?: string;
    summary?: string;
    sections?: { heading: string; content: string }[];
  } | undefined;
  const bili = byId.copy_bilibili?.output_data as {
    title?: string;
    duration_estimate?: string;
    shots?: { time: string; visual: string; voiceover: string }[];
  } | undefined;
  const visual = byId.visual_director?.output_data as {
    cover_headline?: string;
    cover_subline?: string;
    palette?: { bg?: string; accent?: string; badge?: string };
    image_prompt?: string;
  } | undefined;
  const judge = byId.quality_judge?.output_data as {
    score?: number;
    compliance_passed?: boolean;
    strengths?: string[];
    suggestions?: string[];
  } | undefined;

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/70 backdrop-blur-md">
      <div className="flex flex-wrap gap-1 border-b border-slate-800 p-2.5">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              tab === key ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-sm">
        {tab === 'ideas' ? (
          trend?.hot_keywords || strategist?.angles ? (
            <div className="space-y-4">
              {trend ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 space-y-2.5">
                  <div className="text-xs font-bold text-sky-300">受众痛点与热点关键词</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(trend.hot_keywords ?? []).map((kw) => (
                      <span key={kw} className="rounded-md bg-sky-500/15 px-2 py-0.5 text-xs text-sky-300">
                        {kw}
                      </span>
                    ))}
                  </div>
                  <div className="space-y-1 text-xs text-slate-300">
                    {(trend.audience_pain_points ?? []).map((p) => (
                      <div key={p}>• {p}</div>
                    ))}
                  </div>
                  {(trend.reference_hooks ?? []).length ? (
                    <div className="border-t border-slate-800 pt-2 text-xs text-slate-400 space-y-1">
                      <div className="font-semibold text-amber-300">参考切入 Hook：</div>
                      {(trend.reference_hooks ?? []).map((h) => (
                        <div key={h}>→ {h}</div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              {(strategist?.angles ?? []).length ? (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-violet-300">三套可选创作思路与大纲</div>
                  {(strategist?.angles ?? []).map((a) => (
                    <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1">
                      <div className="font-semibold text-slate-100">{a.title}</div>
                      <div className="text-sky-300">Hook：{a.hook}</div>
                      <div className="text-slate-400">结构：{(a.outline ?? []).join(' → ')}</div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyHint text="启动创作流后，受众痛点与多套创作思路将在此展示。" />
          )
        ) : null}

        {tab === 'xhs' ? (
          xhs?.title ? (
            <div className="mx-auto max-w-md rounded-2xl border border-rose-500/30 bg-slate-950 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-medium text-rose-300">
                  小红书图文预览
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${xhs.title}\n\n${xhs.body}\n\n${(xhs.tags ?? []).join(' ')}`)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? '已复制' : '复制全文'}
                </button>
              </div>
              <h3 className="text-base font-bold text-slate-100">{xhs.title}</h3>
              <p className="whitespace-pre-wrap text-xs leading-6 text-slate-300">{xhs.body}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(xhs.tags ?? []).map((tag) => (
                  <span key={tag} className="rounded-md bg-sky-500/10 px-2 py-0.5 text-xs text-sky-300">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <EmptyHint text="拍板选题后，小红书图文将在此实时生成预览。" />
          )
        ) : null}

        {tab === 'wechat' ? (
          wechat?.title ? (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
              <h3 className="text-base font-bold text-slate-100">{wechat.title}</h3>
              <p className="rounded-lg bg-slate-900 p-3 text-xs text-slate-400">{wechat.summary}</p>
              {(wechat.sections ?? []).map((sec) => (
                <div key={sec.heading} className="space-y-1">
                  <h4 className="text-xs font-semibold text-sky-300">{sec.heading}</h4>
                  <p className="text-xs leading-6 text-slate-300">{sec.content}</p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyHint text="拍板选题后，公众号深度长文将在此生成排版预览。" />
          )
        ) : null}

        {tab === 'bilibili' ? (
          bili?.title ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-100">{bili.title}</h3>
                <span className="rounded bg-pink-500/20 px-2 py-0.5 text-xs text-pink-300">{bili.duration_estimate}</span>
              </div>
              <div className="space-y-2">
                {(bili.shots ?? []).map((shot) => (
                  <div key={shot.time} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1">
                    <div className="font-mono text-sky-400">{shot.time} · 画面：{shot.visual}</div>
                    <div className="text-slate-300">口播：{shot.voiceover}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyHint text="拍板选题后，B站分镜脚本将在此生成。" />
          )
        ) : null}

        {tab === 'visual' ? (
          visual?.cover_headline ? (
            <div className="space-y-4">
              <div
                className="rounded-2xl border border-slate-700 p-6 text-center shadow-lg"
                style={{ backgroundColor: visual.palette?.bg ?? '#0F172A' }}
              >
                <span
                  className="inline-block rounded-full px-3 py-0.5 text-xs font-bold text-slate-950"
                  style={{ backgroundColor: visual.palette?.badge ?? '#F59E0B' }}
                >
                  AI 封面预览
                </span>
                <h3 className="mt-3 text-xl font-extrabold" style={{ color: visual.palette?.accent ?? '#38BDF8' }}>
                  {visual.cover_headline}
                </h3>
                <p className="mt-2 text-xs text-slate-300">{visual.cover_subline}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                <div className="mb-1 font-semibold text-slate-400">生图 Prompt</div>
                <p className="text-slate-300">{visual.image_prompt}</p>
              </div>
            </div>
          ) : (
            <EmptyHint text="拍板选题后，视觉封面总监将在此生成封面卡片与 Prompt。" />
          )
        ) : null}

        {tab === 'judge' ? (
          judge?.score !== undefined ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div>
                  <div className="text-xs text-emerald-300">综合质量评分</div>
                  <div className="text-3xl font-black text-emerald-400">{judge.score} / 100</div>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  {judge.compliance_passed ? '合规校验通过' : '需整改'}
                </span>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1.5">
                <div className="font-semibold text-slate-300">亮点</div>
                {(judge.strengths ?? []).map((s) => (
                  <div key={s} className="text-slate-400">• {s}</div>
                ))}
                <div className="pt-2 font-semibold text-amber-300">优化建议</div>
                {(judge.suggestions ?? []).map((s) => (
                  <div key={s} className="text-slate-400">• {s}</div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyHint text="等待并行创作完成后，质量官将输出合规与质量评分报告。" />
          )
        ) : null}

        {tab === 'trace' ? (
          <div className="space-y-4">
            {selectedNode ? (
              <div className="rounded-xl border border-sky-500/30 bg-slate-950 p-3 text-xs">
                <div className="mb-1 font-semibold text-sky-300">
                  当前选中节点：{selectedNode.label} ({selectedNode.node_id})
                </div>
                <pre className="max-h-48 overflow-auto text-[11px] text-slate-300">
                  {JSON.stringify(selectedNode.output_data, null, 2)}
                </pre>
              </div>
            ) : null}
            <div className="space-y-1.5">
              {run.traces.map((t) => (
                <div key={t.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-950 px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono text-sky-400">[{t.node_id}]</span>{' '}
                    <span className="text-slate-300">{t.message}</span>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-500">{t.event_type}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <div className="flex h-48 items-center justify-center text-xs text-slate-500">{text}</div>;
}
