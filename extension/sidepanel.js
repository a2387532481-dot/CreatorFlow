const API_BASE = 'http://127.0.0.1:8788';

const $ = (id) => document.getElementById(id);

let currentRun = null;
let selectedAngleId = 'angle_practical';
let activeTab = 'xhs';

api('/api/config')
  .then((cfg) => {
    if (cfg && cfg.configured) {
      $('modeSelect').value = 'live';
    }
  })
  .catch(() => {});

function showError(msg) {
  const box = $('errorBox');
  if (!msg) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.textContent = msg;
  box.classList.remove('hidden');
}

async function api(path, init) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
  return res.json();
}

$('extractBtn').addEventListener('click', async () => {
  showError('');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('未找到当前活动标签页');
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const url = location.href || '';
        const ytTitle = document.querySelector('h1.ytd-watch-metadata')?.textContent?.trim();
        const title = (ytTitle || document.title || '').replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, '');
        const ytDesc = document.querySelector('#description-inline-expander, ytd-text-inline-expander')?.textContent?.replace(/\s+/g, ' ').trim();
        const articleText = document.querySelector('article, main')?.innerText?.replace(/\s+/g, ' ').trim();
        const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
        const isGenericYtMeta = metaDesc.includes('YouTube 上畅享') || metaDesc.includes('Enjoy the videos and music');
        const body = ytDesc || articleText || (!isGenericYtMeta ? metaDesc : '') || (document.body?.innerText || '').replace(/\s+/g, ' ').trim();
        return { title, url, snippet: body.slice(0, 1200) };
      },
    });
    const info = results?.[0]?.result;
    if (!info) throw new Error('该页面不支持脚本读取');
    $('topicInput').value = info.snippet ? `${info.title}\n参考要点：${info.snippet}` : info.title;
    const meta = $('sourceMeta');
    meta.textContent = `已抓取：${info.url}`;
    meta.classList.remove('hidden');
  } catch (err) {
    showError(`抓取失败：${err.message || err}`);
  }
});

$('startBtn').addEventListener('click', async () => {
  const topic = $('topicInput').value.trim();
  if (!topic) return showError('请先输入选题或抓取网页');
  showError('');
  $('startBtn').disabled = true;
  try {
    const { run_id } = await api('/api/runs', {
      method: 'POST',
      body: JSON.stringify({
        topic,
        platforms: ['xhs', 'wechat', 'bilibili'],
        tone: $('toneInput').value.trim() || '硬核干货',
        mode: $('modeSelect').value,
      }),
    });
    currentRun = await api(`/api/runs/${run_id}`);
    renderRun();
  } catch (err) {
    showError(`连接 CreatorFlow 后端失败（请确认 127.0.0.1:8788 已启动）：${err.message}`);
  } finally {
    $('startBtn').disabled = false;
  }
});

$('approveBtn').addEventListener('click', async () => {
  if (!currentRun) return;
  showError('');
  $('approveBtn').disabled = true;
  try {
    currentRun = await api(`/api/runs/${currentRun.id}/resume`, {
      method: 'POST',
      body: JSON.stringify({
        selected_angle_id: selectedAngleId,
        custom_instruction: $('customInst').value.trim(),
      }),
    });
    renderRun();
  } catch (err) {
    showError(`拍板失败：${err.message}`);
  } finally {
    $('approveBtn').disabled = false;
  }
});

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.tab;
    renderOutput();
  });
});

$('copyBtn').addEventListener('click', () => {
  const text = $('outputText').textContent || '';
  if (!text) return;
  navigator.clipboard.writeText(text);
  $('copyBtn').textContent = '已复制 ✓';
  setTimeout(() => { $('copyBtn').textContent = '复制'; }, 1500);
});

function renderRun() {
  if (!currentRun) return;
  $('pipelineCard').classList.remove('hidden');
  $('costBadge').textContent = `$${currentRun.cost_summary.total_cost_usd.toFixed(5)} · 省 ${currentRun.cost_summary.saved_pct}%`;

  const list = $('nodeList');
  list.innerHTML = '';
  for (const n of currentRun.nodes) {
    const row = document.createElement('div');
    row.className = 'node-item';
    row.innerHTML = `<span>${n.label} <small style="color:#64748b">(${n.tier})</small></span><span style="color:${n.status === 'completed' ? '#34d399' : '#fbbf24'}">${n.status}</span>`;
    list.appendChild(row);
  }

  const angleNode = currentRun.nodes.find((n) => n.node_id === 'angle_strategist');
  const angles = angleNode?.output_data?.angles || [];
  if (currentRun.status === 'waiting_approval' && angles.length) {
    $('hitlCard').classList.remove('hidden');
    const angleList = $('angleList');
    angleList.innerHTML = '';
    selectedAngleId = angles[0].id;
    for (const a of angles) {
      const el = document.createElement('div');
      el.className = `angle-item ${a.id === selectedAngleId ? 'selected' : ''}`;
      el.innerHTML = `<div class="angle-title">${a.title}</div><div class="angle-hook">${a.hook}</div>`;
      el.addEventListener('click', () => {
        selectedAngleId = a.id;
        angleList.querySelectorAll('.angle-item').forEach((x) => x.classList.remove('selected'));
        el.classList.add('selected');
      });
      angleList.appendChild(el);
    }
  } else {
    $('hitlCard').classList.add('hidden');
  }

  if (currentRun.status === 'completed') {
    $('outputCard').classList.remove('hidden');
    renderOutput();
  } else {
    $('outputCard').classList.add('hidden');
  }
}

function renderOutput() {
  if (!currentRun) return;
  const byId = Object.fromEntries(currentRun.nodes.map((n) => [n.node_id, n.output_data]));
  let text = '';
  if (activeTab === 'ideas' && (byId.trend_researcher || byId.angle_strategist)) {
    const tr = byId.trend_researcher || {};
    const ag = byId.angle_strategist?.angles || [];
    text =
      `【热点关键词】${(tr.hot_keywords || []).join(' / ')}\n\n` +
      `【受众痛点】\n- ${(tr.audience_pain_points || []).join('\n- ')}\n\n` +
      `【可选创作思路】\n` +
      ag.map((a) => `• ${a.title}\n  Hook：${a.hook}\n  大纲：${(a.outline || []).join(' → ')}`).join('\n\n');
  } else if (activeTab === 'xhs' && byId.copy_xhs?.title) {
    const d = byId.copy_xhs;
    text = `${d.title}\n\n${d.body}\n\n${(d.tags || []).join(' ')}`;
  } else if (activeTab === 'wechat' && byId.copy_wechat?.title) {
    const d = byId.copy_wechat;
    text = `${d.title}\n\n${d.summary}\n\n` + (d.sections || []).map((s) => `${s.heading}\n${s.content}`).join('\n\n');
  } else if (activeTab === 'bilibili' && byId.copy_bilibili?.title) {
    const d = byId.copy_bilibili;
    text = `${d.title} (${d.duration_estimate})\n\n` + (d.shots || []).map((s) => `[${s.time}] 画面：${s.visual}\n口播：${s.voiceover}`).join('\n\n');
  } else if (activeTab === 'judge' && byId.quality_judge?.score !== undefined) {
    const d = byId.quality_judge;
    text = `综合评分：${d.score}/100\n合规：${d.compliance_passed ? '通过' : '未通过'}\n\n亮点：\n- ${(d.strengths || []).join('\n- ')}\n\n建议：\n- ${(d.suggestions || []).join('\n- ')}`;
  } else {
    text = '暂无该标签页输出';
  }
  $('outputText').textContent = text;
}
