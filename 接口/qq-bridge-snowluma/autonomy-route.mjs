// 可运行的 qq-bridge 自我意识发送端点处理器
//
// 这个模块不直接依赖 qq-bridge 内部变量；桥接端通过依赖注入提供：
//   checkToken(token)
//   getState(key)  -> { unread, lastIncomingAt }
//   isBusy(key)    -> boolean
//   gatewayOnline() -> boolean
//   send(key, text) -> Promise<void>  // 发送原文，并写 self-chat
//
// 参考接入方式见同目录 桥接路由参考.md。

import fs from 'node:fs';
import path from 'node:path';

function defaultReadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function defaultWriteJson(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}
function localDate(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function numberConfig(value, fallback, min = 0) {
  if (value === undefined || value === null || value === '') return { ok: true, value: fallback };
  const n = Number(value);
  if (!Number.isFinite(n) || n < min) return { ok: false, value: fallback };
  return { ok: true, value: n };
}

export function createAutonomyHandler(deps = {}) {
  const rootDir = path.resolve(deps.rootDir || process.cwd());
  const readJson = deps.readJson || defaultReadJson;
  const writeJson = deps.writeJson || defaultWriteJson;
  const checkToken = deps.checkToken || (() => false);
  const getState = deps.getState || (() => ({ unread: 0, lastIncomingAt: 0 }));
  const isBusy = deps.isBusy || (() => false);
  const gatewayOnline = deps.gatewayOnline || (() => true);
  const send = deps.send;
  const isSensitive = deps.isSensitive || (() => false);
  const now = deps.now || (() => Date.now());

  return async function handle({ token, body } = {}) {
    const reply = (status, payload) => ({ status, body: payload });
    if (!(await checkToken(token))) return reply(401, { ok: false, reason: 'forbidden' });
    if (typeof send !== 'function') return reply(500, { ok: false, reason: 'not-wired' });

    const cfg = readJson(path.join(rootDir, 'mind-config.json'), {});
    if (cfg.autoSendEnabled !== true) return reply(200, { ok: false, reason: 'disabled' });

    const ownerKey = String(deps.ownerKey || cfg.ownerKey || '');
    const key = String(body?.key ?? '').trim();
    const intentId = String(body?.intentId ?? '').trim();
    const text = String(body?.text ?? '').trim();

    if (!ownerKey || key !== ownerKey) return reply(403, { ok: false, reason: 'forbidden' });
    if (!text || text.length > 500) return reply(400, { ok: false, reason: 'bad-text' });
    if (isSensitive(text)) return reply(400, { ok: false, reason: 'sensitive' });

    if (!(await gatewayOnline())) return reply(200, { ok: false, reason: 'offline' });
    const silence = numberConfig(cfg.autoSendSilenceMinutes, 10, 0);
    const max = numberConfig(cfg.autoSendMaxPerDay, 2, 0);
    const cooldown = numberConfig(cfg.autoSendCooldownMinutes, 30, 0);
    if (!silence.ok || !max.ok || !cooldown.ok) {
      return reply(500, { ok: false, reason: 'config-error' });
    }
    const st = (await getState(key)) || {};
    const silenceMs = silence.value * 60000;
    if (Number(st.unread || 0) > 0 || now() - Number(st.lastIncomingAt || 0) < silenceMs) {
      return reply(200, { ok: false, reason: 'quiet' });
    }
    if (await isBusy(key)) return reply(200, { ok: false, reason: 'busy' });

    const sentFile = path.join(rootDir, 'autonomy-sent.json');
    const sent = readJson(sentFile, {});
    const date = localDate(now());
    const state = sent.date === date ? sent : { date, ids: [], count: 0, lastSentAt: 0 };
    state.ids = Array.isArray(state.ids) ? state.ids : [];
    if (intentId && state.ids.includes(intentId)) {
      return reply(200, { ok: true, skipped: true, reason: 'duplicate' });
    }
    if (Number(state.count || 0) >= max.value) return reply(200, { ok: false, reason: 'limit' });
    if (state.lastSentAt && now() - Number(state.lastSentAt) < cooldown.value * 60000) {
      return reply(200, { ok: false, reason: 'cooldown' });
    }

    try {
      await send(key, text);
    } catch (e) {
      return reply(502, { ok: false, reason: 'send-failed', error: String(e?.message ?? e) });
    }

    if (intentId) state.ids.push(intentId);
    state.count = Number(state.count || 0) + 1;
    state.lastSentAt = now();
    writeJson(sentFile, state);
    return reply(200, { ok: true, sent: true });
  };
}
