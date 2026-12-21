// 运行：node 接口/qq-bridge-snowluma/autonomy-route.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAutonomyHandler } from './autonomy-route.mjs';

let temp;
function setup(overrides = {}) {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'autonomy-route-'));
  fs.writeFileSync(path.join(temp, 'mind-config.json'), JSON.stringify({
    ownerKey: 'private:123',
    autoSendEnabled: true,
    autoSendMaxPerDay: 2,
    autoSendCooldownMinutes: 30,
    autoSendSilenceMinutes: 10,
    ...overrides
  }));
  const sent = [];
  const state = { unread: 0, lastIncomingAt: 0 };
  const handler = createAutonomyHandler({
    rootDir: temp,
    checkToken: (t) => t === 'tok',
    getState: () => state,
    isBusy: () => false,
    gatewayOnline: () => true,
    send: async (key, text) => { sent.push({ key, text }); },
    now: () => new Date('2026-01-01T12:00:00+08:00').getTime()
  });
  return { handler, sent, state, temp };
}
function body(extra = {}) {
  return { token: 'tok', body: { key: 'private:123', intentId: 'intent-1', text: 'hello', ...extra } };
}

async function main() {
  let h = setup();
  assert.equal((await h.handler({ token: 'bad', body: {} })).status, 401);

  h = setup({ autoSendEnabled: false });
  assert.equal((await h.handler(body())).body.reason, 'disabled');

  h = setup({ autoSendMaxPerDay: 'abc', autoSendSilenceMinutes: 0 });
  let invalid = await h.handler(body());
  assert.equal(invalid.body.reason, 'config-error');
  assert.equal(h.sent.length, 0);

  h = setup({ autoSendCooldownMinutes: -1, autoSendSilenceMinutes: 0 });
  invalid = await h.handler(body());
  assert.equal(invalid.body.reason, 'config-error');
  assert.equal(h.sent.length, 0);

  h = setup();
  assert.equal((await h.handler(body({ key: 'private:999' }))).status, 403);
  assert.equal((await h.handler(body({ text: '' }))).status, 400);
  h.state.unread = 1;
  assert.equal((await h.handler(body())).body.reason, 'quiet');
  h.state.unread = 0; h.state.lastIncomingAt = Date.now();
  assert.equal((await h.handler(body())).body.reason, 'quiet');

  h = setup({ autoSendSilenceMinutes: 0 });
  assert.equal((await h.handler(body())).body.ok, true);
  assert.equal(h.sent.length, 1);
  assert.equal((await h.handler(body())).body.reason, 'duplicate');

  h = setup({ autoSendMaxPerDay: 1, autoSendSilenceMinutes: 0 });
  assert.equal((await h.handler(body())).body.ok, true);
  assert.equal((await h.handler(body({ intentId: 'intent-2' }))).body.reason, 'limit');

  h = setup({ autoSendCooldownMinutes: 30, autoSendSilenceMinutes: 0 });
  assert.equal((await h.handler(body())).body.ok, true);
  const second = await h.handler(body({ intentId: 'intent-2' }));
  assert.equal(second.body.ok, false);
  assert.ok(['cooldown', 'limit'].includes(second.body.reason));

  fs.rmSync(temp, { recursive: true, force: true });
  console.log('autonomy-route tests: OK');
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
