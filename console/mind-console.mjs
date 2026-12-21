// mind-console.mjs — 自我意识控制台（独立服务，不参与自我意识本体逻辑）
//
// 只做两件事：
//   1. 读写数据目录下的 autonomy.json（总开关）
//   2. 只读展示 mind-log / state / self-model / intents
//
// 不启动、不停止、不控制 QQ、桥接、DSH 或本体。
// 监听 127.0.0.1，默认端口 3198；可用 SELF_ROOT / CONSOLE_PORT 覆盖。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.env.SELF_ROOT || process.cwd());
const CONSOLE = path.join(ROOT, 'console');
const PUBLIC = path.join(CONSOLE, 'public');
const ASSETS = path.join(CONSOLE, 'assets');
const CONSOLE_CONFIG = path.join(ROOT, 'console-config.json');
const CONSOLE_CFG = (() => {
  try { return JSON.parse(fs.readFileSync(CONSOLE_CONFIG, 'utf8')); } catch { return {}; }
})();
const MIND_CONFIG = path.join(ROOT, 'mind-config.json');
const MIND_CFG = (() => {
  try { return JSON.parse(fs.readFileSync(MIND_CONFIG, 'utf8')); } catch { return {}; }
})();
const AUTONOMY = path.join(ROOT, 'autonomy.json');
const STATE = path.join(ROOT, 'state.json');
const BUDGET = path.join(ROOT, 'budget.json');
const MIND_LOG = path.join(ROOT, 'mind-log');
const SELF_MODEL = (() => {
  const raw = process.env.SELF_MODEL_PATH || MIND_CFG.selfModelPath || 'self-model.json';
  return path.isAbsolute(String(raw)) ? String(raw) : path.resolve(ROOT, String(raw));
})();
const SELF_PROPOSAL = path.join(ROOT, 'self-model.proposal.json');
const SELF_HISTORY = path.join(ROOT, 'self-model.history.jsonl');
const INTENTS = path.join(ROOT, 'intents.jsonl');

const HOST = process.env.CONSOLE_HOST || '127.0.0.1';
const PORT = (() => {
  const n = Number(process.env.CONSOLE_PORT || CONSOLE_CFG.port || 3198);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : 3198;
})();
const MAX_DAYS = 7;

function readJson(file, fallback) {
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

function autonomy() {
  const v = readJson(AUTONOMY, { enabled: true });
  return { enabled: v.enabled !== false, updatedAt: v.updatedAt || null };
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function readThoughts(days = MAX_DAYS) {
  const n = Math.max(1, Math.min(MAX_DAYS, Number(days) || MAX_DAYS));
  const cutoff = Date.now() - n * 86400000;
  const out = [];
  let names = [];
  try { names = fs.readdirSync(MIND_LOG); } catch { return out; }
  for (const name of names) {
    if (!/^day-\d{4}-\d{2}-\d{2}\.jsonl$/.test(name)) continue;
    const file = path.join(MIND_LOG, name);
    let lines = [];
    try { lines = fs.readFileSync(file, 'utf8').split('\n'); } catch { continue; }
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        const t = Number(r.t || r.time || 0);
        if (!t || t < cutoff) continue;
        out.push({
          t,
          time: new Date(t).toLocaleString('zh-CN', { hour12: false }),
          kind: String(r.kind || 'thought'),
          text: String(r.text || ''),
          mood: String(r.mood || ''),
          mode: String(r.mode || 'chat'),
          topic: String(r.topic || '')
        });
      } catch {}
    }
  }
  return out.sort((a, b) => b.t - a.t);
}

function countToday(entries) {
  const today = dayKey();
  return entries.filter((e) => dayKey(new Date(e.t)) === today).length;
}

function consoleConfig() {
  const cfg = readJson(CONSOLE_CONFIG, {}) || {};
  const pick = (name) => {
    const base = path.basename(String(name || '').trim());
    if (!base || base === '.' || base === '..') return null;
    const file = path.join(ASSETS, base);
    if (!fs.existsSync(file)) return null;
    return `/assets/${encodeURIComponent(base)}`;
  };
  return {
    ok: true,
    title: String(cfg.title || '自我意识控制台'),
    background: pick(cfg.background),
    icon: pick(cfg.icon)
  };
}

function status() {
  const a = autonomy();
  const state = readJson(STATE, {});
  const budget = readJson(BUDGET, {});
  const thoughts = readThoughts(MAX_DAYS);
  const pid = Number(state.pid || 0) || 0;
  const running = pid > 0 && isAlive(pid);
  const today = new Date();
  const phase = String(state.phase || (running ? 'unknown' : 'stopped'));
  return {
    ok: true,
    now: Date.now(),
    nowText: today.toLocaleString('zh-CN', { hour12: false }),
    autonomy: a.enabled,
    autonomyUpdatedAt: a.updatedAt,
    running,
    pid: pid || null,
    phase,
    phaseText: ({
      sleeping: '睡着',
      waking: '正在想',
      active: '活跃中',
      silent: '安静',
      stopped: '未启动',
      unknown: '运行中'
    })[phase] || phase,
    nextWakeAt: state.nextWakeAt || null,
    nextWakeText: state.nextWakeAt ? new Date(state.nextWakeAt).toLocaleString('zh-CN', { hour12: false }) : null,
    activeUntil: state.activeUntil || null,
    todayThoughts: countToday(thoughts),
    totalThoughts: thoughts.length,
    tokenToday: Number(budget.used || budget.today || 0) || 0,
    tokenLimit: Number(budget.limit || 2000000) || 2000000,
    selfModelVersion: readJson(SELF_MODEL, {}).version || null,
    selfModelUpdatedAt: readJson(SELF_MODEL, {}).updatedAt || null,
    proposalPending: fs.existsSync(SELF_PROPOSAL)
  };
}


const ALLOWED_MODEL_FIELDS = new Set(['identity', 'selfView', 'values', 'habits', 'preferences']);

function appendHistory(entry) {
  fs.appendFileSync(SELF_HISTORY, JSON.stringify(entry) + '\n', 'utf8');
}

function applyProposal(proposal) {
  if (!proposal || !Array.isArray(proposal.changes) || !proposal.changes.length) {
    throw new Error('提案缺少 changes');
  }
  const model = readJson(SELF_MODEL, null) || {
    version: 0,
    identity: '我是一个 AI 伙伴，不是人类。',
    selfView: '',
    values: [],
    updatedAt: null
  };
  for (const change of proposal.changes) {
    const field = String(change?.field || '');
    if (!ALLOWED_MODEL_FIELDS.has(field)) throw new Error('不允许修改字段：' + field);
    const to = change.to;
    if (Array.isArray(to)) {
      if (to.length > 10 || to.some((x) => typeof x !== 'string' || x.length > 80)) throw new Error('数组字段不合法：' + field);
      model[field] = to.map((x) => x.trim()).filter(Boolean);
    } else if (typeof to === 'string') {
      if (to.length > 500) throw new Error('字段过长：' + field);
      model[field] = to.trim();
    } else {
      throw new Error('字段类型不合法：' + field);
    }
  }
  model.version = Number(model.version || 0) + 1;
  model.updatedAt = new Date().toISOString();
  writeJsonAtomic(SELF_MODEL, model);
  appendHistory({ at: Date.now(), status: 'approved', id: proposal.id || null, changes: proposal.changes, version: model.version });
  try { fs.unlinkSync(SELF_PROPOSAL); } catch {}
  return model;
}

function selfModel() {
  return {
    ok: true,
    model: readJson(SELF_MODEL, null),
    proposal: readJson(SELF_PROPOSAL, null)
  };
}

function intents() {
  const out = [];
  try {
    for (const line of fs.readFileSync(INTENTS, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        out.push({
          at: r.at || r.t || 0,
          time: r.at ? new Date(Number(r.at)).toLocaleString('zh-CN', { hour12: false }) : '',
          text: String(r.text || ''),
          status: String(r.status || 'pending')
        });
      } catch {}
    }
  } catch {}
  return { ok: true, intents: out.slice(-50).reverse() };
}

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'cache-control': 'no-store'
  });
  res.end(data);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStatic(res, pathname, base = PUBLIC) {
  const name = path.basename(pathname);
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) return json(res, 400, { ok: false, error: 'bad asset' });
  const file = path.join(base, name);
  if (!fs.existsSync(file)) return json(res, 404, { ok: false, error: 'not found' });
  const ext = path.extname(name).toLowerCase();
  const mime = ext === '.png' ? 'image/png'
    : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
    : ext === '.css' ? 'text/css; charset=utf-8'
    : ext === '.js' ? 'text/javascript; charset=utf-8'
    : 'application/octet-stream';
  res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-cache' });
  res.end(fs.readFileSync(file));
}

function postAllowed(req) {
  if (req.method !== 'POST') return true;
  const origin = req.headers.origin;
  if (origin) {
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }
  if (String(req.headers['sec-fetch-site'] || '') === 'cross-site') return false;
  // 同机 CLI/脚本通常没有 Origin；浏览器表单/跨站请求会带 Origin。
  return true;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(url.pathname);
  if (!postAllowed(req)) return json(res, 403, { ok: false, error: 'cross-origin POST is not allowed' });
  try {
    if (req.method === 'GET' && pathname === '/') {
      const html = fs.readFileSync(path.join(PUBLIC, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(html);
    }
    if (req.method === 'GET' && pathname.startsWith('/assets/')) {
      return serveStatic(res, pathname, ASSETS);
    }
    if (req.method === 'GET' && pathname === '/api/health') {
      return json(res, 200, { ok: true, pid: process.pid, port: PORT });
    }
    if (req.method === 'GET' && pathname === '/api/console-config') {
      return json(res, 200, consoleConfig());
    }
    if (req.method === 'GET' && pathname === '/api/status') {
      return json(res, 200, status());
    }
    if (req.method === 'GET' && pathname === '/api/thoughts') {
      const days = Number(url.searchParams.get('days') || MAX_DAYS);
      const list = readThoughts(days);
      return json(res, 200, { ok: true, days: Math.min(MAX_DAYS, days), thoughts: list });
    }
    if (req.method === 'GET' && pathname === '/api/self-model') {
      return json(res, 200, selfModel());
    }
    if (req.method === 'GET' && pathname === '/api/intents') {
      return json(res, 200, intents());
    }
    if (req.method === 'POST' && pathname === '/api/self-model/approve') {
      const proposal = readJson(SELF_PROPOSAL, null);
      if (!proposal) return json(res, 404, { ok: false, error: '没有待批提案' });
      try {
        const model = applyProposal(proposal);
        return json(res, 200, { ok: true, model });
      } catch (e) {
        return json(res, 400, { ok: false, error: e.message });
      }
    }
    if (req.method === 'POST' && pathname === '/api/self-model/reject') {
      const proposal = readJson(SELF_PROPOSAL, null);
      if (!proposal) return json(res, 404, { ok: false, error: '没有待批提案' });
      appendHistory({ at: Date.now(), status: 'rejected', id: proposal.id || null, changes: proposal.changes || [] });
      try { fs.unlinkSync(SELF_PROPOSAL); } catch {}
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/autonomy') {
      const raw = await readBody(req);
      let body = {};
      try { body = JSON.parse(raw); } catch {}
      if (typeof body.enabled !== 'boolean') return json(res, 400, { ok: false, error: 'enabled 必须是 true/false' });
      writeJsonAtomic(AUTONOMY, { enabled: body.enabled, updatedAt: new Date().toISOString() });
      return json(res, 200, { ok: true, ...status() });
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (e) {
    return json(res, 500, { ok: false, error: String(e?.message ?? e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`self-awareness console: http://${HOST}:${PORT}/`);
});
