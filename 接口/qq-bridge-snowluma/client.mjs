#!/usr/bin/env node
// qq-bridge-snowluma 参考客户端
//
// 这是一个可运行的客户端，用于调用 qq-bridge 的：
//   POST /api/autonomy/send
//
// 用法（模块）：
//   import { sendIntent, health } from './client.mjs';
//
// 用法（命令行）：
//   node client.mjs health --bridge http://127.0.0.1:3100 --token-file path/to/token
//   node client.mjs send --bridge http://127.0.0.1:3100 --token-file path/to/token \
//        --key private:YOUR_QQ --intent-id test-1 --text "测试消息"
//
// 注意：这个客户端只负责调用接口；是否发送、静默/冷却/上限/去重由桥接端点判断。
// 不要将 token 写入仓库。

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export function loadToken(tokenFile = '', envToken = process.env.ADAPTER_TOKEN || '') {
  if (envToken) return String(envToken).trim();
  if (!tokenFile) return '';
  try { return fs.readFileSync(tokenFile, 'utf8').trim(); } catch { return ''; }
}

export async function health({ bridgeUrl, token, timeoutMs = 5000 }) {
  const base = String(bridgeUrl || '').replace(/\/+$/, '');
  if (!base) throw new Error('bridgeUrl is required');
  const res = await fetch(`${base}/api/health`, {
    headers: token ? { 'x-console-token': token } : {},
    signal: AbortSignal.timeout(timeoutMs)
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok && body.ok !== false, status: res.status, body };
}

export async function sendIntent({ bridgeUrl, token, ownerKey, intentId, text, timeoutMs = 20000 }) {
  const base = String(bridgeUrl || '').replace(/\/+$/, '');
  if (!base) throw new Error('bridgeUrl is required');
  if (!ownerKey) throw new Error('ownerKey is required');
  if (!token) throw new Error('token is required');
  if (!text || !String(text).trim()) throw new Error('text is required');
  const res = await fetch(`${base}/api/autonomy/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-console-token': token
    },
    body: JSON.stringify({ key: ownerKey, intentId, text }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const body = await res.json().catch(() => ({}));
  if (res.ok && body.ok === true) return { ok: true, ...body };
  return { ok: false, status: res.status, ...body };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { out.help = true; continue; }
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      out[k] = v;
    } else out._.push(a);
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (args.help || !cmd) {
    console.log(`Usage:
  node client.mjs health --bridge URL [--token-file PATH]
  node client.mjs send --bridge URL --key KEY --text TEXT --intent-id ID [--token-file PATH]`);
    return;
  }
  const bridgeUrl = args.bridge || 'http://127.0.0.1:3100';
  const token = loadToken(args['token-file'] || '');
  if (cmd === 'health') {
    console.log(JSON.stringify(await health({ bridgeUrl, token }), null, 2));
    return;
  }
  if (cmd === 'send') {
    console.log(JSON.stringify(await sendIntent({
      bridgeUrl,
      token,
      ownerKey: args.key,
      intentId: args['intent-id'] || `manual-${Date.now()}`,
      text: args.text
    }), null, 2));
    return;
  }
  throw new Error(`unknown command: ${cmd}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
