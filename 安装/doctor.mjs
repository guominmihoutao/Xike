#!/usr/bin/env node
// 自我意识系统环境诊断器（只读）
//
// 用法：
//   node 安装/doctor.mjs
//   node 安装/doctor.mjs --json
//
// 不修改任何文件，不打印任何 token。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const JSON_OUT = process.argv.includes('--json');
const HELP = process.argv.includes('--help') || process.argv.includes('-h');

const checks = [];
function add(level, id, title, detail = '', fix = '') {
  checks.push({ level, id, title, detail, fix });
}
function readJson(file) {
  try { return { ok: true, value: JSON.parse(fs.readFileSync(file, 'utf8')) }; }
  catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}
function resolvePath(value) {
  if (!value) return '';
  return path.isAbsolute(String(value)) ? String(value) : path.resolve(ROOT, String(value));
}
function exists(file) { return !!file && fs.existsSync(file); }
function major(version) { return Number(String(version).replace(/^v/i, '').split('.')[0]) || 0; }
async function probe(url, { token = '', timeoutMs = 3000, method = 'GET' } = {}) {
  try {
    const res = await fetch(url, {
      method,
      headers: token ? { 'x-console-token': token } : {},
      signal: AbortSignal.timeout(timeoutMs)
    });
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, error: String(e?.message ?? e) };
  }
}

async function run() {
  const nodeMajor = major(process.version);
  add(nodeMajor >= 20 ? 'OK' : 'FAIL', 'node', 'Node.js 版本', process.version,
    nodeMajor >= 20 ? '' : '请安装 Node.js 20 或更高版本');
  add('INFO', 'platform', '系统', `${process.platform} ${process.arch}`);
  add('INFO', 'root', '项目目录', ROOT);

  try {
    fs.accessSync(ROOT, fs.constants.W_OK);
    add('OK', 'writable', '项目目录可写', ROOT);
  } catch {
    add('FAIL', 'writable', '项目目录可写', ROOT, '请检查目录权限，或把项目放到可写目录');
  }

  const configFile = path.join(ROOT, 'mind-config.json');
  const cfgResult = readJson(configFile);
  if (!cfgResult.ok) {
    add('FAIL', 'config', 'mind-config.json', '文件不存在或不是合法 JSON', '先复制 mind-config.example.json 为 mind-config.json，并按 INSTALL.md 填写');
  } else {
    add('OK', 'config', 'mind-config.json', configFile);
  }
  const cfg = cfgResult.ok ? cfgResult.value : {};

  // owner
  if (!cfg.ownerKey) {
    add('FAIL', 'ownerKey', 'ownerKey', '未填写', '设置为主人私聊 key，例如 private:YOUR_QQ');
  } else if (!/^private:\d+$/.test(String(cfg.ownerKey))) {
    add('FAIL', 'ownerKey', 'ownerKey', String(cfg.ownerKey), '当前内核只应处理主人私聊；请使用 private:数字 形式');
  } else {
    add('OK', 'ownerKey', 'ownerKey', String(cfg.ownerKey));
  }

  // adapter token
  const tokenPath = resolvePath(cfg.adapter?.consoleTokenPath);
  const envToken = String(process.env.ADAPTER_TOKEN || '').trim();
  if (envToken) add('OK', 'token', '适配器令牌', '已通过环境变量 ADAPTER_TOKEN 提供');
  else if (exists(tokenPath)) {
    let size = 0;
    try { size = fs.statSync(tokenPath).size; } catch {}
    add(size > 0 ? 'OK' : 'FAIL', 'token', '适配器令牌文件', tokenPath, size > 0 ? '' : '令牌文件为空');
  } else {
    add('FAIL', 'token', '适配器令牌', tokenPath || '未配置', '设置 adapter.consoleTokenPath，或设置环境变量 ADAPTER_TOKEN');
  }

  // adapter URL
  const bridgeUrl = String(cfg.adapter?.bridgeUrl || '').replace(/\/+$/, '');
  const sendUrl = String(cfg.adapter?.sendUrl || (bridgeUrl ? `${bridgeUrl}/api/autonomy/send` : ''));
  add(sendUrl ? 'OK' : 'FAIL', 'sendUrl', '发送接口地址', sendUrl || '未配置',
    sendUrl ? '' : '配置 adapter.bridgeUrl 或 adapter.sendUrl');
  if (bridgeUrl) {
    const r = await probe(`${bridgeUrl}/api/health`, { token: envToken || (exists(tokenPath) ? (() => { try { return fs.readFileSync(tokenPath, 'utf8').trim(); } catch { return ''; } })() : '') });
    if (!r.ok) add('FAIL', 'bridge', '桥接健康检查', r.error || '无法连接', '确认 qq-bridge 已启动，端口和 bridgeUrl 一致');
    else if (r.status === 401 || r.status === 403) add('FAIL', 'bridge', '桥接健康检查', `HTTP ${r.status}`, '检查 adapter.consoleTokenPath / ADAPTER_TOKEN 是否正确');
    else if (r.status >= 500) add('FAIL', 'bridge', '桥接健康检查', `HTTP ${r.status}`, '检查桥接日志');
    else add('OK', 'bridge', '桥接健康检查', `HTTP ${r.status}`);
  }

  // DSH client
  const dshClient = resolvePath(cfg.dsh?.clientPath);
  if (!dshClient || !exists(dshClient)) {
    add('FAIL', 'dshClient', 'dsh-client.js', dshClient || '未配置', '配置 dsh.clientPath，指向可用的 dsh-client.js');
  } else {
    add('OK', 'dshClient', 'dsh-client.js', dshClient);
  }

  // DSH config and address
  const dshConfigPath = resolvePath(cfg.dsh?.bridgeConfig);
  let dshConfig = {};
  if (dshConfigPath) {
    const r = readJson(dshConfigPath);
    if (r.ok) { dshConfig = r.value; add('OK', 'dshConfig', 'DSH 配置文件', dshConfigPath); }
    else add('FAIL', 'dshConfig', 'DSH 配置文件', dshConfigPath, '文件不存在或不是合法 JSON');
  } else if (!cfg.dsh?.baseUrl) {
    add('FAIL', 'dshConfig', 'DSH 地址', '未配置', '配置 dsh.bridgeConfig 或 dsh.baseUrl');
  }
  const dshUrl = String(dshConfig?.dsh?.baseUrl || cfg.dsh?.baseUrl || '').replace(/\/+$/, '');
  if (dshUrl) {
    const r = await probe(dshUrl);
    if (r.ok) add('OK', 'dsh', 'DSH 可达', dshUrl);
    else add('FAIL', 'dsh', 'DSH 可达', dshUrl, '启动 DSH，并确认地址和端口；端口变化后更新配置');
  }

  // chat directories
  const dirs = Array.isArray(cfg.chat?.incomingDirs) ? cfg.chat.incomingDirs : [];
  if (!dirs.length) {
    add('FAIL', 'chatDirs', '聊天目录', '未配置 chat.incomingDirs', '至少配置一个包含 day-*.jsonl 的目录');
  }
  for (const raw of dirs) {
    const dir = resolvePath(raw);
    if (!fs.existsSync(dir)) {
      add('FAIL', 'chatDirs', '聊天目录', dir, '创建目录，或把 chat.incomingDirs 指向正确的聊天数据目录');
      continue;
    }
    const files = fs.readdirSync(dir).filter((x) => /^day-\d{4}-\d{2}-\d{2}\.jsonl$/.test(x));
    if (!files.length) {
      add('WARN', 'chatFiles', '聊天文件', `${dir} 没有 day-*.jsonl`, '先启动桥接产生当天聊天，或指向正确的目录');
      continue;
    }
    let rows = 0, bad = 0, lastKey = '';
    for (const f of files.slice(-3)) {
      for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
        if (!line.trim()) continue;
        rows++;
        try { const r = JSON.parse(line); lastKey = r.key || lastKey; } catch { bad++; }
      }
    }
    if (bad) add('WARN', 'chatFiles', '聊天文件', `${dir} 有 ${bad} 行无法解析`, '检查 JSONL 是否有损坏行');
    if (cfg.ownerKey && lastKey && lastKey !== cfg.ownerKey) {
      add('FAIL', 'chatKey', '聊天 key 对齐', `最后一条 key=${lastKey}，ownerKey=${cfg.ownerKey}`, '确认 chat.incomingDirs 和 ownerKey 是否匹配');
    } else if (rows) {
      add('OK', 'chatDir', '聊天目录', `${dir}（近 3 个文件 ${rows} 行）`);
    }
  }

  // optional files
  const selfModelRaw = cfg.selfModelPath || process.env.SELF_MODEL_PATH || 'self-model.json';
  const selfModel = resolvePath(selfModelRaw);
  if (exists(selfModel)) add('OK', 'selfModel', '自我认知文件', selfModel);
  else add('WARN', 'selfModel', '自我认知文件', `${selfModel} 不存在`, '复制 self-model.example.json 为 self-model.json，或检查 selfModelPath');

  const consoleConfig = path.join(ROOT, 'console-config.json');
  if (exists(consoleConfig)) add('OK', 'consoleConfig', 'console-config.json', consoleConfig);
  else add('INFO', 'consoleConfig', 'console-config.json', '不存在，控制台使用默认无背景/无图标样式');

  const autoSend = cfg.autoSendEnabled === true;
  if (autoSend) {
    add('WARN', 'autoSend', 'autoSendEnabled', '当前为 true', '只有确认桥接端限流/冷却/去重已经实现后，才保持开启');
  } else {
    add('OK', 'autoSend', 'autoSendEnabled', '当前为 false（安全默认）');
  }

  const failed = checks.filter((c) => c.level === 'FAIL');
  const report = {
    ok: failed.length === 0,
    root: ROOT,
    checks,
    counts: {
      ok: checks.filter((c) => c.level === 'OK').length,
      warn: checks.filter((c) => c.level === 'WARN').length,
      fail: failed.length
    }
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`自我意识 doctor — ${ROOT}`);
    for (const c of checks) {
      const prefix = c.level === 'OK' ? '[OK]  ' : c.level === 'WARN' ? '[WARN]' : c.level === 'FAIL' ? '[FAIL]' : '[INFO]';
      console.log(`${prefix} ${c.title}${c.detail ? ': ' + c.detail : ''}`);
      if (c.fix) console.log(`       修复: ${c.fix}`);
    }
    console.log(`\n结果: ${report.counts.ok} OK, ${report.counts.warn} WARN, ${report.counts.fail} FAIL`);
    if (failed.length) console.log('下一步: 按上面的 FAIL 修复；不要猜路径，不要打印 token。');
    else console.log('下一步: 配置完成后运行安装流程；默认不要开启自动发送。');
  }
  process.exitCode = failed.length ? 1 : 0;
}

if (HELP) {
  console.log('用法: node 安装/doctor.mjs [--json] [--help]');
  console.log('只读检查环境，不修改文件，不打印 token。');
} else {
  run().catch((e) => {
    if (JSON_OUT) console.log(JSON.stringify({ ok: false, error: String(e?.message ?? e) }));
    else console.error('doctor 异常:', e?.message ?? e);
    process.exitCode = 1;
  });
}
