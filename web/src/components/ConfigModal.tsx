'use client';

import { KeyRound, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { getLiveConfig, saveLiveConfig } from '@/lib/api';
import type { LiveConfig } from '@/lib/types';

export function ConfigModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (c: LiveConfig) => void }) {
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [fastModel, setFastModel] = useState('gemini-2.5-flash');
  const [strongModel, setStrongModel] = useState('claude-sonnet-4');
  const [judgeModel, setJudgeModel] = useState('gpt-4o-mini');
  const [preview, setPreview] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    getLiveConfig()
      .then((c) => {
        setBaseUrl(c.base_url);
        setFastModel(c.fast_model);
        setStrongModel(c.strong_model);
        setJudgeModel(c.judge_model);
        setPreview(c.api_key_preview);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await saveLiveConfig({
        base_url: baseUrl,
        api_key: apiKey || undefined,
        fast_model: fastModel,
        strong_model: strongModel,
        judge_model: judgeModel,
      });
      onSaved(updated);
      setApiKey('');
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <KeyRound className="h-4 w-4 text-sky-400" />
            Live 实盘模型与中转站配置（写入本地 .env）
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-400">OpenAI 兼容接口地址 (Base URL)</span>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">
              API Key {preview ? `（当前已配置：${preview}，留空则保持不变）` : '（未配置）'}
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200"
            />
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-emerald-300">Fast 路由模型</span>
              <input
                value={fastModel}
                onChange={(e) => setFastModel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-violet-300">Strong 主笔模型</span>
              <input
                value={strongModel}
                onChange={(e) => setStrongModel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-amber-300">Judge 质检模型</span>
              <input
                value={judgeModel}
                onChange={(e) => setJudgeModel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-700 px-3 py-1.5 text-xs text-slate-300">
            取消
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中...' : '保存配置'}
          </button>
        </div>
      </div>
    </div>
  );
}
