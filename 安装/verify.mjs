#!/usr/bin/env node
// 自我意识系统分阶段验证
//
// 默认：
//   - 运行 doctor
//   - 检查 mind.mjs --status
//   - 启动并检查一次控制台，然后关闭
//   - 不调用模型，不发送任何 QQ 消息
//
// 用法：
//   node 安装/verify.mjs
//   node 安装/verify.mjs --json
//   node 安装/verify.mjs --no-console

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const NODE = process.execPath;
const JSON_OUT = process.argv.includes('--json');
const NO_CONSOLE = process.argv.includes('--no-console');
const HELP = process.argv.includes('--help') || process.argv.includes('-h');

const stages = [];
function add(id, ok, detail, fix = '') {
  stages.push({ id, ok, detail, fix });
}
function runSync(args) {
  return spawnSync(NODE, args, { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
}
async function waitHealth(url, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(1200) });
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}
function consolePort() {
  const c = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'console-config.json'), 'utf8')); } catch { return {}; } })();
  return Number(process.env.CONSOLE_PORT || c.port || 3198);
}

async function main() {
  if (HELP) {
    console.log('用法: node 安装/verify.mjs [--json] [--no-console]');
    console.log('默认不调用模型、不发送 QQ 消息。');
    return;
  }

  // 1. doctor
  const doctor = runSync([path.join('安装', 'doctor.mjs'), '--json']);
  let doctorReport = null;
  try { doctorReport = JSON.parse(doctor.stdout); } catch {}
  const doctorOk = doctor.status === 0 && doctorReport?.ok === true;
  add('doctor', doctorOk, doctorOk ? 'doctor 通过' : 'doctor 未通过', doctorOk ? '' : '按 doctor 输出的 FAIL 缺项修复；不要猜路径');

  // 2. mind --status
  const status = runSync(['mind.mjs', '--status']);
  add('mind-status', status.status === 0, status.status === 0 ? 'mind.mjs --status 可运行' : `退出码 ${status.status}`,
    status.status === 0 ? '' : '检查 mind.mjs 语法和配置读取');

  // 3. console (optional)
  if (!NO_CONSOLE) {
    const port = consolePort();
    const healthUrl = `http://127.0.0.1:${port}/api/health`;
    let child = null;
    let ok = false;
    try {
      ok = await waitHealth(healthUrl, 1200);
    } catch {}
    if (!ok) {
      child = spawn(NODE, [path.join('console', 'mind-console.mjs')], {
        cwd: ROOT,
        env: { ...process.env, CONSOLE_PORT: String(port) },
        stdio: 'ignore'
      });
      ok = await waitHealth(healthUrl, 6000);
    }
    if (ok) {
      try {
        const cfg = await (await fetch(`http://127.0.0.1:${port}/api/console-config`, { signal: AbortSignal.timeout(2000) })).json();
        ok = cfg?.ok === true;
      } catch { ok = false; }
    }
    if (child) {
      try { child.kill(); } catch {}
    }
    add('console', ok, ok ? `控制台可访问（${healthUrl}）` : `控制台无法访问（${healthUrl}）`,
      ok ? '' : '检查端口占用、console/mind-console.mjs 和 CONSOLE_PORT');
  }

  const ok = stages.every((s) => s.ok);
  const report = { ok, root: ROOT, stages };
  if (JSON_OUT) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`自我意识 verify — ${ROOT}`);
    for (const s of stages) {
      console.log(`${s.ok ? '[OK]  ' : '[FAIL]'} ${s.id}: ${s.detail}`);
      if (s.fix) console.log(`       修复: ${s.fix}`);
    }
    console.log(`\n结果: ${ok ? '通过' : '失败'}`);
    console.log('注意: 本脚本不调用模型，不发送 QQ 消息，也不验证真实发送限流。');
  }
  process.exitCode = ok ? 0 : 1;
}

main().catch((e) => {
  if (JSON_OUT) console.log(JSON.stringify({ ok: false, error: String(e?.message ?? e) }));
  else console.error('verify 异常:', e?.message ?? e);
  process.exitCode = 1;
});
