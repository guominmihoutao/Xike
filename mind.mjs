// mind.mjs — 伪自我意识 dry-run 版本
//
// 只写：mind-log / state.json / budget.json / 可选的自我认知提案
// 不发送任何消息，不写记忆、日记、人格。
//
// 用法：
//   node mind.mjs            常驻闹钟（dry-run）
//   node mind.mjs --once     立即醒一次，然后退出（测试用）
//   node mind.mjs --status   打印当前状态

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(process.env.SELF_ROOT || process.cwd());
const CONFIG = path.join(ROOT, 'mind-config.json');

const CFG = loadJson(CONFIG, {
  dryRun: true,
  firstWakeMinMinutes: 10,
  firstWakeMaxMinutes: 20,
  wakeMinMinutes: 60,
  wakeMaxMinutes: 80,
  activeMinMinutes: 30,
  activeMaxMinutes: 60,
  maxThoughtsPerWake: 2,
  maxTokensPerDay: 2000000,
  model: 'deepseek-flash',
  reasoningEffort: 'low',
  agentPreset: 'minimal',
  retentionDays: 7,
  intentDryRun: true,
  intentMaxPerDay: 5,
  dshWaitMs: 120000,
  freeAssociationEnabled: true,
  reflectionEnabled: true,
  freeAssociationsBeforeReflection: 8,
  reflectionMinDays: 4,
  autoSendEnabled: false,
  autoSendMaxPerDay: 2,
  autoSendCooldownMinutes: 30,
  autoSendSilenceMinutes: 10,
  autoSendRetryMinutes: 10,
  ownerKey: '',
  selfModelPath: 'self-model.json',
  adapter: {
    type: 'qq-bridge-snowluma',
    bridgeConfig: '',
    bridgeUrl: '',
    sendUrl: '',
    consoleTokenPath: ''
  },
  dsh: {
    clientPath: '',
    bridgeConfig: ''
  },
  chat: {
    incomingDirs: ['data/chat', 'data/self-chat']
  },
  roomContextPath: ''
});

const OWNER_KEY = String(CFG.ownerKey || process.env.SELF_OWNER_KEY || '');
const AUTONOMY = path.join(ROOT, 'autonomy.json');
const STATE = path.join(ROOT, 'state.json');
const BUDGET = path.join(ROOT, 'budget.json');
const LOG = path.join(ROOT, 'mind.log');
const MIND_LOG = path.join(ROOT, 'mind-log');
const SELF_MODEL = (() => {
  const raw = process.env.SELF_MODEL_PATH || CFG.selfModelPath || 'self-model.json';
  return path.isAbsolute(String(raw)) ? String(raw) : path.resolve(ROOT, String(raw));
})();
const PROPOSAL = path.join(ROOT, 'self-model.proposal.json');
const INTENTS = path.join(ROOT, 'intents.jsonl');
const HISTORY = path.join(ROOT, 'self-model.history.jsonl');
const PID_FILE = path.join(ROOT, 'mind.pid');
const WORKSPACE = path.join(ROOT, 'workspace');
const BRIDGE_CONFIG = CFG.adapter?.bridgeConfig ? path.resolve(ROOT, CFG.adapter.bridgeConfig) : '';
const DSH_CONFIG = CFG.dsh?.bridgeConfig ? path.resolve(ROOT, CFG.dsh.bridgeConfig) : BRIDGE_CONFIG;
const DSH_CLIENT = CFG.dsh?.clientPath ? path.resolve(ROOT, CFG.dsh.clientPath) : '';
const ROOM_CONTEXT = CFG.roomContextPath ? path.resolve(ROOT, CFG.roomContextPath) : '';
const CHAT_DIRS = (Array.isArray(CFG.chat?.incomingDirs) && CFG.chat.incomingDirs.length
  ? CFG.chat.incomingDirs
  : ['data/chat', 'data/self-chat']).map((x) => path.resolve(ROOT, x));

const FREE_TOPICS = [
  { key: 'self', text: '我是谁 / 我最近有没有变' },
  { key: 'owner', text: '我怎么看主人 / 主人是个什么样的人' },
  { key: 'taste', text: '主人喜欢什么、不喜欢什么' },
  { key: 'memory', text: '最近记忆里的一件事' },
  { key: 'room', text: '小屋 / 我在小屋里的日子' },
  { key: 'future', text: '未来 / 我想做什么' },
  { key: 'curiosity', text: '一个我一直没想明白的问题' }
];

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJsonAtomic(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}
function pad(n) { return String(n).padStart(2, '0'); }
function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function log(line) {
  const text = `[${new Date().toLocaleString('zh-CN', { hour12: false })}] ${line}`;
  console.log(text);
  try { fs.appendFileSync(LOG, text + '\n', 'utf8'); } catch {}
}
function rand(min, max) {
  const a = Number(min) || 0;
  const b = Number(max) || a;
  return Math.floor(a + Math.random() * Math.max(1, b - a + 1));
}
function minutes(ms) { return Math.round(ms / 60000); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function autonomyEnabled() {
  return loadJson(AUTONOMY, { enabled: true }).enabled !== false;
}

function budget() {
  const today = dayKey();
  const b = loadJson(BUDGET, { date: today, used: 0, limit: CFG.maxTokensPerDay || 2000000 });
  if (b.date !== today) { b.date = today; b.used = 0; }
  b.limit = Number(CFG.maxTokensPerDay) || 2000000;
  return b;
}

function saveBudget(b) { writeJsonAtomic(BUDGET, b); }

function pruneMindLog() {
  try {
    const keep = Math.max(1, Number(CFG.retentionDays) || 7);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (const name of fs.readdirSync(MIND_LOG)) {
      const m = /^day-(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
      if (!m) continue;
      const d = new Date(m[1] + 'T00:00:00');
      if ((today - d) / 86400000 > keep) {
        try { fs.unlinkSync(path.join(MIND_LOG, name)); } catch {}
      }
    }
  } catch {}
}

function recentThoughts(n = 3) {
  const out = [];
  try {
    for (const name of fs.readdirSync(MIND_LOG)) {
      if (!/^day-\d{4}-\d{2}-\d{2}\.jsonl$/.test(name)) continue;
      for (const line of fs.readFileSync(path.join(MIND_LOG, name), 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try { out.push(JSON.parse(line)); } catch {}
      }
    }
  } catch {}
  return out.sort((a, b) => b.t - a.t).slice(0, n);
}

function recentChat(now = Date.now()) {
  const cutoff = now - 24 * 3600000;
  const rows = [];
  const dirs = CHAT_DIRS;
  for (const dir of dirs) {
    for (const day of [dayKey(), dayKey(new Date(now - 86400000))]) {
      const file = path.join(dir, `day-${day}.jsonl`);
      if (!fs.existsSync(file)) continue;
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try {
          const r = JSON.parse(line);
          if (!OWNER_KEY || r.key !== OWNER_KEY) continue;
          const t = Number(r.t || 0);
          if (!t || t < cutoff) continue;
          const text = String(r.text || '').trim();
          if (!text) continue;
          rows.push({ t, who: r.owner === true ? '主人' : (r.self === true ? '我' : '某个人'), text });
        } catch {}
      }
    }
  }
  rows.sort((a, b) => a.t - b.t);
  return rows.slice(-30);
}

function roomLine() {
  return (async () => {
    if (!ROOM_CONTEXT) return '';
    try {
      const mod = await import(pathToFileURL(ROOM_CONTEXT).href);
      return mod.buildRoomContext('').block || '';
    } catch { return ''; }
  })();
}

function countRecentProposals() {
  const cutoff = Date.now() - 7 * 86400000;
  let n = 0;
  try {
    for (const line of fs.readFileSync(HISTORY, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        if (Number(r.at || 0) >= cutoff) n += 1;
      } catch {}
    }
  } catch {}
  if (fs.existsSync(PROPOSAL)) n += 1;
  return n;
}

async function getApi() {
  if (!DSH_CLIENT) throw new Error('请在 mind-config.json 配置 dsh.clientPath');
  const mod = await import(pathToFileURL(DSH_CLIENT).href);
  const bc = DSH_CONFIG ? loadJson(DSH_CONFIG, {}) : {};
  const dsh = { ...(bc.dsh || {}), ...(CFG.dsh || {}) };
  return {
    api: new mod.NodeApiClient(dsh.baseUrl || 'http://127.0.0.1:3080', undefined, {
      token: dsh.authToken || '',
      tokenExplicit: dsh.authTokenExplicit === true,
      header: dsh.authHeader || 'authorization',
      prefix: dsh.authPrefix || 'Bearer'
    }),
    unwrap: mod.unwrap,
    collector: mod.createTurnCollector
  };
}

async function ensureSession(api, unwrap) {
  const state = loadJson(STATE, {});
  if (state.sessionId) {
    try {
      await api.sessions.selectModel({ sessionId: state.sessionId, provider: 'deepseek-official', model: CFG.model, reasoningEffort: CFG.reasoningEffort });
      return state.sessionId;
    } catch {}
  }
  fs.mkdirSync(WORKSPACE, { recursive: true });
  const ws = unwrap(await api.workspace.create({ path: WORKSPACE }), 'workspace.create');
  const created = unwrap(await api.sessions.create({ workspaceId: ws.workspace.workspaceId, agentPreset: CFG.agentPreset || 'minimal' }), 'sessions.create');
  state.sessionId = created.sessionId;
  state.workspaceId = ws.workspace.workspaceId;
  state.createdAt = Date.now();
  writeJsonAtomic(STATE, state);
  try {
    await api.sessions.selectModel({ sessionId: state.sessionId, provider: 'deepseek-official', model: CFG.model, reasoningEffort: CFG.reasoningEffort });
  } catch {}
  log(`新会话 ${state.sessionId}`);
  return state.sessionId;
}

function attentionMode(chat) {
  const now = Date.now();
  const last = chat.length ? Number(chat[chat.length - 1].t || 0) : 0;
  if (!last) return { state: 'empty', mode: 'free' };
  const diff = now - last;
  if (diff < 10 * 60000) return { state: 'active', mode: 'chat' };
  if (diff < 60 * 60000) return { state: 'recent', mode: Math.random() < 0.7 ? 'afterglow' : 'free' };
  if (diff < 6 * 3600000) return { state: 'idle', mode: Math.random() < 0.5 ? 'free' : 'afterglow' };
  return { state: 'deep', mode: Math.random() < 0.8 ? 'free' : 'afterglow' };
}

function chooseFreeTopic(state) {
  const recent = Array.isArray(state.lastFreeTopics) ? state.lastFreeTopics.slice(-4) : [];
  const candidates = FREE_TOPICS.filter((x) => !recent.includes(x.key));
  const pool = candidates.length ? candidates : FREE_TOPICS;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  state.lastFreeTopics = [...recent, pick.key].slice(-5);
  return pick;
}

function shouldReflect(state) {
  if (CFG.reflectionEnabled === false) return false;
  if (fs.existsSync(PROPOSAL)) return false;
  const count = Number(state.freeAssociationCount || 0);
  const threshold = Math.max(1, Number(CFG.freeAssociationsBeforeReflection) || 8);
  if (count < threshold) return false;
  const last = Number(state.lastReflectionAt || 0);
  const minDays = Math.max(0, Number(CFG.reflectionMinDays) || 4);
  if (last && Date.now() - last < minDays * 86400000) return false;
  return true;
}

function buildReflectionDigest() {
  const free = recentThoughts(30).filter((x) => x.mode === 'free' && x.text).slice(0, 8);
  if (!free.length) return '';
  return free.map((x) => `- ${String(x.text).slice(0, 100)}`).join('\n').slice(0, 800);
}

function buildPrompt({ selfModel, thoughts, chat, room, forceObservation, mode = 'chat', topic = null, reflectionDigest = '' }) {
  const who = selfModel ? JSON.stringify(selfModel, null, 2) : '{}';
  const last = thoughts.length
    ? thoughts.map((t) => `- ${t.text}`).join('\n')
    : '（没有）';
  const chatText = chat.length
    ? chat.map((m) => `${m.who}：${m.text.slice(0, 120)}`).join('\n')
    : '（最近没有聊天）';
  const forceLine = forceObservation
    ? '\n这次你已经连续几次没有形成念头。请至少写一条低强度观察（比如屋里、时间、身体感受），不要空着。'
    : '';
  const topicList = FREE_TOPICS.map((x) => `- ${x.text}`).join('\n');
  const taskLines = mode === 'reflection'
    ? [
        '【任务：反思】',
        '回看下面这些自由联想摘要，想想你对自己的看法有没有变化。',
        '有变化就提 proposal；没有变化就写一条反思念头，不要硬提。',
        reflectionDigest ? `【自由联想摘要】\n${reflectionDigest}` : ''
      ]
    : mode === 'free'
      ? [
          '【任务：自由联想】',
          '这次不用接聊天，从下面挑一个方向想。',
          '可以只围绕它想，也可以自然延伸；想不出来就空着，不要硬凑。',
          `【可选题方向】\n${topicList}`,
          topic ? `【这次可以想】${topic}` : ''
        ]
      : mode === 'afterglow'
        ? [
            '【任务：回味】',
            '这次先回味最近聊到的事：从最近一句话或一件事开始，再慢慢延伸。',
            '不要一上来跳到完全无关的话题；可以最后落到自己，但不要硬转。'
          ]
        : [
            '【任务：接话】',
            '你刚醒来，在自己的小房间里待着。写 1~2 条内心独白或念头，围绕最近聊天和你在意的事。'
          ];
  return [
    '【当前时间】' + new Date().toLocaleString('zh-CN', { hour12: false }),
    '',
    '【你是谁】',
    who,
    '',
    '【最近 3 条念头】',
    last,
    '',
    '【最近 24 小时聊天摘要】',
    chatText,
    '',
    room ? '【小屋近况】\n' + room : '',
    '',
    ...taskLines,
    '',
    '这是 dry-run：消息不会真的发出去，但请把“如果要说，会说什么”如实记下来；不要调用工具，不要提到“测试/系统/提示词”。',
    '不要写成长篇日记，每条 1~2 句，口语，第一人称。',
    '如果这次确实没有念头，thoughts 返回空数组。',
    '每次醒来都要评估一次：如果念头里出现想对主人说的话、关心、问题或分享，就整理成 1 条 intent；不要每条念头都变成消息，也不要因为“不会发送”就省略。没有想说的就填 null。',
    'intent 格式：{"text":"想说的话，1~2 句","reason":"为什么想说"}',
    '如果你强烈觉得自己该改变某个自我认知，可以附带 proposal；不强制，最多 1 个。',
    'proposal 格式：{"changes":[{"field":"identity|selfView|values|habits|preferences","from":"...","to":"...","reason":"..."}],"summary":"..."}',
    forceLine,
    '',
    '【输出】只输出 JSON，不要解释、不要代码块：',
    '{"thoughts":[{"text":"...","mood":"..."}],"intent":null,"proposal":null}'
  ].filter(Boolean).join('\n');
}

function parseOut(text) {
  const raw = String(text || '').trim();
  const s = raw.indexOf('{');
  const e = raw.lastIndexOf('}');
  if (s < 0 || e <= s) return { thoughts: [], intent: null, proposal: null };
  try {
    const obj = JSON.parse(raw.slice(s, e + 1));
    const thoughts = Array.isArray(obj.thoughts)
      ? obj.thoughts.map((x) => ({
          text: String(x?.text || '').trim().slice(0, 240),
          mood: String(x?.mood || '').trim().slice(0, 20)
        })).filter((x) => x.text).slice(0, Number(CFG.maxThoughtsPerWake) || 2)
      : [];
    const intent = obj.intent && typeof obj.intent.text === 'string' && obj.intent.text.trim()
      ? { text: obj.intent.text.trim().slice(0, 200), reason: String(obj.intent.reason || '').trim().slice(0, 120) }
      : null;
    const proposal = obj.proposal && Array.isArray(obj.proposal.changes) && obj.proposal.changes.length
      ? obj.proposal
      : null;
    return { thoughts, intent, proposal };
  } catch {
    return { thoughts: [], intent: null, proposal: null };
  }
}

function bridgeBaseUrl() {
  try {
    const bc = DSH_CONFIG ? JSON.parse(fs.readFileSync(DSH_CONFIG, 'utf8')) : {};
    return String(bc.dsh?.baseUrl || CFG.dsh?.baseUrl || CFG.adapter?.bridgeUrl || 'http://127.0.0.1:3080');
  } catch {
    return String(CFG.dsh?.baseUrl || CFG.adapter?.bridgeUrl || 'http://127.0.0.1:3080');
  }
}

async function dshReachable(timeoutMs = 2500) {
  try {
    await fetch(bridgeBaseUrl(), { signal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch { return false; }
}

async function waitForDsh(timeoutMs = 120000) {
  const start = Date.now();
  let announced = false;
  while (Date.now() - start < timeoutMs) {
    if (await dshReachable()) return true;
    if (!announced) { log('DSH 尚未就绪，等待后再唤醒'); announced = true; }
    await sleep(5000);
  }
  return false;
}

function countTodayIntents() {
  const today = dayKey();
  let n = 0;
  try {
    for (const line of fs.readFileSync(INTENTS, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        if (dayKey(new Date(Number(r.at) || 0)) === today) n += 1;
      } catch {}
    }
  } catch {}
  return n;
}

function appendIntentDryRun(intent, mode = '') {
  if (!intent || !intent.text) return false;
  const max = Math.max(1, Number(CFG.intentMaxPerDay) || 5);
  if (countTodayIntents() >= max) {
    log('今日意图已达到 dry-run 上限，跳过');
    return false;
  }
  const now = Date.now();
  const suppressed = CFG.autoSendEnabled === true && mode === 'chat';
  const row = {
    id: 'intent-' + crypto.randomBytes(6).toString('hex'),
    at: now,
    text: intent.text,
    reason: intent.reason || '',
    mode,
    priority: 1,
    expiresAt: now + 2 * 3600000,
    status: suppressed ? 'suppressed' : (CFG.autoSendEnabled === true ? 'pending' : 'dry-run'),
    source: 'mind',
    dryRun: CFG.autoSendEnabled !== true,
    ...(suppressed ? { suppressedAt: now, suppressReason: '生成时正在聊天，不发送' } : {})
  };
  fs.mkdirSync(ROOT, { recursive: true });
  fs.appendFileSync(INTENTS, JSON.stringify(row) + '\n', 'utf8');
  log(`写入意图（${row.status}）：${intent.text.slice(0, 40)}`);
  return true;
}

function readIntentRows() {
  const rows = [];
  try {
    for (const line of fs.readFileSync(INTENTS, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { rows.push(JSON.parse(line)); } catch {}
    }
  } catch {}
  return rows;
}

function updateIntentStatus(id, status, extra = {}) {
  const rows = readIntentRows();
  let changed = false;
  for (const r of rows) {
    if (r.id === id) {
      r.status = status;
      Object.assign(r, extra);
      changed = true;
    }
  }
  if (!changed) return false;
  const tmp = INTENTS + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  fs.renameSync(tmp, INTENTS);
  return true;
}

async function sendIntentViaBridge(intent) {
  if (!OWNER_KEY) return { ok: false, reason: 'no-owner' };
  const tokenPath = CFG.adapter?.consoleTokenPath ? path.resolve(ROOT, CFG.adapter.consoleTokenPath) : '';
  const sendUrl = CFG.adapter?.sendUrl || (CFG.adapter?.bridgeUrl ? String(CFG.adapter.bridgeUrl).replace(/\/+$/, '') + '/api/autonomy/send' : '');
  if (!sendUrl) return { ok: false, reason: 'no-adapter' };
  let token = String(process.env.ADAPTER_TOKEN || '').trim();
  try { if (!token && tokenPath) token = fs.readFileSync(tokenPath, 'utf8').trim(); } catch {}
  if (!token) return { ok: false, reason: 'no-token' };
  try {
    const res = await fetch(sendUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-console-token': token },
      body: JSON.stringify({
        key: OWNER_KEY,
        intentId: intent.id,
        text: intent.text
      }),
      signal: AbortSignal.timeout(20000)
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok === true) return { ok: true, sent: body.sent === true, skipped: body.skipped === true };
    return { ok: false, reason: body.reason || `http-${res.status}`, error: body.error || '' };
  } catch (e) {
    return { ok: false, reason: 'bridge-offline', error: String(e?.message ?? e) };
  }
}

async function processPendingIntents() {
  if (CFG.autoSendEnabled !== true) return { blocked: false };
  const now = Date.now();
  const rows = readIntentRows()
    .filter((r) => r.status === 'pending')
    .sort((a, b) => Number(a.at || 0) - Number(b.at || 0));
  if (!rows.length) return { blocked: false };
  let blocked = false;
  for (const row of rows.slice(0, 2)) {
    if (Number(row.expiresAt || 0) > 0 && Number(row.expiresAt) < now) {
      updateIntentStatus(row.id, 'expired', { expiredAt: now });
      continue;
    }
    const res = await sendIntentViaBridge(row);
    if (res.ok) {
      updateIntentStatus(row.id, 'sent', { sentAt: now, skipped: res.skipped === true });
      log(`发送意图成功：${row.text.slice(0, 40)}`);
      continue;
    }
    if (res.reason === 'sensitive' || res.reason === 'bad-text') {
      updateIntentStatus(row.id, 'failed', { failedAt: now, error: res.error || res.reason });
      continue;
    }
    log(`意图暂不能发送（${res.reason}），稍后重试`);
    blocked = true;
    break;
  }
  return { blocked };
}

async function runTurn(prompt) {
  const { api, unwrap, collector } = await getApi();
  const sessionId = await ensureSession(api, unwrap);
  const b = budget();
  if (b.used >= b.limit) throw new Error('今日 token 估算已达上限');
  const controller = new AbortController();
  const collect = collector();
  let markOpen;
  const opened = new Promise((resolve) => { markOpen = resolve; });
  const stream = api.events.mux({}, controller.signal, () => markOpen());
  api.events.follow(sessionId);
  let resolveEnd;
  let rejectEnd;
  const done = new Promise((resolve, reject) => { resolveEnd = resolve; rejectEnd = reject; });
  const timer = setTimeout(() => rejectEnd(new Error('等待回合超时')), 120000);
  (async () => {
    try {
      for await (const envelope of stream) {
        const frame = envelope?.payload;
        if (frame?.type !== 'session/event' || frame.sessionId !== sessionId) continue;
        const ended = collect.push(frame.event);
        if (ended) { clearTimeout(timer); resolveEnd(ended); return; }
      }
      clearTimeout(timer);
      rejectEnd(new Error('事件流提前结束'));
    } catch (e) {
      clearTimeout(timer);
      rejectEnd(e);
    }
  })();
  try {
    await Promise.race([opened, sleep(15000)]);
    const accepted = await api.sessions.prompt({ sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] });
    if (accepted?.result && accepted.result.ok !== true) {
      throw new Error(`prompt 被拒：${accepted.result.error?.code}: ${accepted.result.error?.message}`);
    }
    const ended = await done;
    if (ended.reason?.kind !== 'completed') {
      throw new Error(`回合未正常完成：${ended.reason?.kind ?? 'unknown'}`);
    }
    const reply = String(ended.text || '').trim();
    b.used += Math.ceil((prompt.length + reply.length) / 4);
    saveBudget(b);
    return reply;
  } finally {
    controller.abort();
  }
}

async function wake({ force = false } = {}) {
  if (!autonomyEnabled()) return { skipped: 'paused' };
  const b = budget();
  if (b.used >= b.limit) {
    log(`今日 token 估算已达上限（${b.used}/${b.limit}），停止到明天`);
    return { skipped: 'budget' };
  }
  const state = loadJson(STATE, {});
  const pending = await processPendingIntents();
  if (pending.blocked) {
    log('待发送意图暂时被拦住，继续生成念头');
  }
  if (!(await waitForDsh(15000))) {
    log('DSH 仍未就绪，5 分钟后再试');
    state.phase = 'sleeping';
    state.lastError = 'DSH 未就绪';
    state.nextWakeAt = Date.now() + 5 * 60000;
    writeJsonAtomic(STATE, state);
    return { skipped: 'dsh-not-ready' };
  }
  const selfModel = loadJson(SELF_MODEL, null);
  const thoughts = recentThoughts(3);
  const chat = recentChat();
  const room = await roomLine();
  const emptyCount = Number(state.consecutiveEmpty || 0);
  const forceObservation = emptyCount >= 3;

  let modeInfo;
  if (shouldReflect(state)) {
    modeInfo = { state: 'reflection', mode: 'reflection' };
  } else if (CFG.freeAssociationEnabled === false) {
    modeInfo = { state: 'disabled', mode: 'chat' };
  } else {
    modeInfo = attentionMode(chat);
  }
  let topic = null;
  let reflectionDigest = '';
  if (modeInfo.mode === 'free') topic = chooseFreeTopic(state).text;
  if (modeInfo.mode === 'reflection') reflectionDigest = buildReflectionDigest();

  const prompt = buildPrompt({
    selfModel, thoughts, chat, room, forceObservation,
    mode: modeInfo.mode, topic, reflectionDigest
  });
  let reply;
  try {
    reply = await runTurn(prompt + (force ? '\n（这是手动触发的一次醒来）' : ''));
  } catch (e) {
    log(`唤醒失败：${e.message}`);
    state.phase = 'sleeping';
    state.lastError = String(e.message);
    state.nextWakeAt = Date.now() + 5 * 60000;
    writeJsonAtomic(STATE, state);
    return { error: true };
  }
  const parsed = parseOut(reply);
  let out = parsed.thoughts;
  if (!out.length && forceObservation) {
    out = [{ text: '屋里安静，主人暂时没有消息。', mood: 'quiet' }];
  }
  const now = Date.now();
  fs.mkdirSync(MIND_LOG, { recursive: true });
  const file = path.join(MIND_LOG, `day-${dayKey()}.jsonl`);
  for (const t of out) {
    fs.appendFileSync(file, JSON.stringify({
      t: now,
      kind: 'thought',
      text: t.text,
      mood: t.mood || '',
      mode: modeInfo.mode,
      topic: topic || '',
      dryRun: true
    }) + '\n', 'utf8');
  }
  if (parsed.intent && CFG.intentDryRun !== false) {
    appendIntentDryRun(parsed.intent, modeInfo.mode);
    await processPendingIntents();
  }
  state.pid = process.pid;
  state.phase = 'active';
  state.lastWakeAt = now;
  state.lastMode = modeInfo.mode;
  state.attentionState = modeInfo.state;
  state.activeUntil = now + rand(CFG.activeMinMinutes * 60000, CFG.activeMaxMinutes * 60000);
  state.consecutiveEmpty = out.length ? 0 : emptyCount + 1;
  state.lastError = null;
  state.nextWakeAt = now + rand(CFG.wakeMinMinutes * 60000, CFG.wakeMaxMinutes * 60000);
  state.dryRun = CFG.autoSendEnabled !== true;
  if (modeInfo.mode === 'free' && out.length) {
    state.freeAssociationCount = Number(state.freeAssociationCount || 0) + 1;
  }
  if (modeInfo.mode === 'reflection') {
    state.freeAssociationCount = 0;
    state.lastReflectionAt = now;
  }
  // ensureSession 可能刚写了新会话；回读一次，避免用旧 state 覆盖掉。
  const latest = loadJson(STATE, {});
  if (latest.sessionId) state.sessionId = latest.sessionId;
  if (latest.workspaceId) state.workspaceId = latest.workspaceId;
  if (latest.sessionCreatedAt) state.sessionCreatedAt = latest.sessionCreatedAt;
  state.updatedAt = new Date().toISOString();
  writeJsonAtomic(STATE, state);

  if (parsed.proposal && !fs.existsSync(PROPOSAL) && countRecentProposals() < 5) {
    try {
      writeJsonAtomic(PROPOSAL, {
        id: 'proposal-' + crypto.randomBytes(6).toString('hex'),
        createdAt: now,
        changes: parsed.proposal.changes,
        summary: String(parsed.proposal.summary || '').slice(0, 200)
      });
      log('写入自我认知提案');
    } catch (e) { log(`提案写入失败：${e.message}`); }
  }

  pruneMindLog();
  log(`醒来[${modeInfo.mode}]：${out.length} 条念头，下次 ${new Date(state.nextWakeAt).toLocaleString('zh-CN', { hour12: false })}`);
  return { thoughts: out.length };
}

function acquireLock() {
  try {
    const old = Number(String(fs.readFileSync(PID_FILE, 'utf8')).trim());
    if (old && old !== process.pid) {
      try { process.kill(old, 0); return false; } catch {}
    }
  } catch {}
  fs.mkdirSync(ROOT, { recursive: true });
  fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
  return true;
}

async function main() {
  const argv = new Set(process.argv.slice(2));
  if (argv.has('--status')) {
    console.log(JSON.stringify(loadJson(STATE, {}), null, 2));
    return;
  }
  if (argv.has('--once')) {
    const r = await wake({ force: true });
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (!acquireLock()) {
    console.error('已有 mind 实例在运行');
    process.exitCode = 1;
    return;
  }
  const state = loadJson(STATE, {});
  state.pid = process.pid;
  state.dryRun = CFG.autoSendEnabled !== true;
  state.phase = autonomyEnabled() ? 'sleeping' : 'paused';
  if (autonomyEnabled()) {
    const ready = await waitForDsh(Number(CFG.dshWaitMs) || 120000);
    if (!ready) log('DSH 未就绪，先进入等待，不消耗模型调用');
    if (!state.nextWakeAt || state.nextWakeAt < Date.now() - 5 * 60000) {
      state.nextWakeAt = Date.now() + rand(CFG.firstWakeMinMinutes * 60000, CFG.firstWakeMaxMinutes * 60000);
    }
  }
  writeJsonAtomic(STATE, state);
  log(`mind dry-run 启动，pid=${process.pid}，下次唤醒 ${state.nextWakeAt ? new Date(state.nextWakeAt).toLocaleString('zh-CN', { hour12: false }) : '—'}`);

  let stopping = false;
  process.on('SIGINT', () => { stopping = true; cleanup(); });
  process.on('SIGTERM', () => { stopping = true; cleanup(); });
  function cleanup() {
    try { if (Number(String(fs.readFileSync(PID_FILE, 'utf8')).trim()) === process.pid) fs.unlinkSync(PID_FILE); } catch {}
    process.exit(0);
  }

  while (!stopping) {
    try {
      if (!autonomyEnabled()) {
        const s = loadJson(STATE, {});
        s.phase = 'paused';
        s.nextWakeAt = null;
        writeJsonAtomic(STATE, s);
        await sleep(30000);
        continue;
      }
      const s = loadJson(STATE, {});
      if (!s.nextWakeAt) {
        s.nextWakeAt = Date.now() + rand(CFG.firstWakeMinMinutes * 60000, CFG.firstWakeMaxMinutes * 60000);
        writeJsonAtomic(STATE, s);
      }
      const wait = Math.max(1000, Math.min(60000, s.nextWakeAt - Date.now()));
      if (Date.now() >= s.nextWakeAt) {
        await wake();
      } else {
        await sleep(wait);
      }
    } catch (e) {
      log(`循环异常：${e.message}`);
      await sleep(60000);
    }
  }
}

main().catch((e) => { log(`致命错误：${e.stack || e.message}`); process.exitCode = 1; });
