#!/usr/bin/env node
// 自我意识系统配置生成器
//
// 只在项目目录内生成/更新 mind-config.json。
// 不猜主人 QQ、DSH 路径、网关路径或令牌。
//
// 用法：
//   node 安装/setup.mjs --dry-run --owner-key private:YOUR_QQ ...
//   node 安装/setup.mjs --owner-key private:YOUR_QQ ...
//
// 参数缺少时不会写入配置，避免生成一份“看起来成功、其实不能用”的配置。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CONFIG = path.join(ROOT, 'mind-config.json');
const EXAMPLE = path.join(ROOT, 'mind-config.example.json');
const BACKUP_DIR = path.join(ROOT, 'backups');

function parseArgs(argv) {
  const out = { _: [], chatDirs: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') { out.dryRun = true; continue; }
    if (a === '--help' || a === '-h') { out.help = true; continue; }
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      if (k === 'chat-dir') out.chatDirs.push(v);
      else out[k] = v;
    } else out._.push(a);
  }
  return out;
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeAtomic(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}
function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`用法:
  node 安装/setup.mjs [--dry-run] [选项]

选项:
  --owner-key KEY            主人私聊 key，例如 private:YOUR_QQ
  --self-model-path PATH     用户自己的自我认知 JSON 路径（可选）
  --dsh-client PATH          dsh-client.js 路径
  --dsh-config PATH          DSH/桥接配置文件路径
  --bridge-config PATH       adapter.bridgeConfig（可选）
  --bridge-url URL           桥接 base URL
  --send-url URL             /api/autonomy/send 完整 URL
  --token-file PATH          console token 文件
  --chat-dir PATH            聊天目录（可重复）
  --dsh-base-url URL         直接提供 DSH baseUrl（可选）
  --dry-run                  只打印，不写入
`);
    return;
  }

  let cfg;
  if (fs.existsSync(CONFIG)) {
    try {
      cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
    } catch (e) {
      console.error('mind-config.json 不是合法 JSON，未修改任何文件: ' + String(e?.message ?? e));
      console.error('请先修复现有配置，或手动移走后重新运行 setup。');
      process.exitCode = 1;
      return;
    }
  } else {
    cfg = readJson(EXAMPLE, {});
  }
  const set = (fn) => { if (fn !== undefined && fn !== '') fn(); };
  set(args['owner-key'] && (() => { cfg.ownerKey = args['owner-key']; }));
  set(args['self-model-path'] && (() => { cfg.selfModelPath = args['self-model-path']; }));
  set(args['dsh-client'] && (() => { cfg.dsh ||= {}; cfg.dsh.clientPath = args['dsh-client']; }));
  set(args['dsh-config'] && (() => { cfg.dsh ||= {}; cfg.dsh.bridgeConfig = args['dsh-config']; }));
  set(args['dsh-base-url'] && (() => { cfg.dsh ||= {}; cfg.dsh.baseUrl = args['dsh-base-url']; }));
  set(args['bridge-config'] && (() => { cfg.adapter ||= {}; cfg.adapter.bridgeConfig = args['bridge-config']; }));
  set(args['bridge-url'] && (() => { cfg.adapter ||= {}; cfg.adapter.bridgeUrl = args['bridge-url']; }));
  set(args['send-url'] && (() => { cfg.adapter ||= {}; cfg.adapter.sendUrl = args['send-url']; }));
  set(args['token-file'] && (() => { cfg.adapter ||= {}; cfg.adapter.consoleTokenPath = args['token-file']; }));
  if (args.chatDirs.length) {
    cfg.chat ||= {};
    cfg.chat.incomingDirs = args.chatDirs;
  }

  // 环境变量只作为 fallback，不覆盖显式参数
  if (!cfg.ownerKey && process.env.SELF_OWNER_KEY) cfg.ownerKey = process.env.SELF_OWNER_KEY;
  if (cfg.dsh && !cfg.dsh.clientPath && process.env.DSH_CLIENT_PATH) cfg.dsh.clientPath = process.env.DSH_CLIENT_PATH;
  if (cfg.dsh && !cfg.dsh.bridgeConfig && process.env.DSH_CONFIG_PATH) cfg.dsh.bridgeConfig = process.env.DSH_CONFIG_PATH;
  cfg.autoSendEnabled = cfg.autoSendEnabled === true;
  cfg.dryRun = cfg.dryRun !== false;

  const missing = [];
  if (!cfg.ownerKey) missing.push('ownerKey');
  if (!cfg.dsh?.clientPath) missing.push('dsh.clientPath');
  if (!cfg.dsh?.bridgeConfig && !cfg.dsh?.baseUrl) missing.push('dsh.bridgeConfig 或 dsh.baseUrl');
  if (!cfg.adapter?.sendUrl && !cfg.adapter?.bridgeUrl) missing.push('adapter.sendUrl 或 adapter.bridgeUrl');
  if (!cfg.adapter?.consoleTokenPath && !process.env.ADAPTER_TOKEN) missing.push('adapter.consoleTokenPath 或 ADAPTER_TOKEN');
  if (!Array.isArray(cfg.chat?.incomingDirs) || !cfg.chat.incomingDirs.length) missing.push('chat.incomingDirs');

  const backupFile = fs.existsSync(CONFIG) ? path.join(BACKUP_DIR, `mind-config.${stamp()}.json`) : '';
  console.log(JSON.stringify({ dryRun: !!args.dryRun, config: CONFIG, backup: backupFile, missing, autoSendEnabled: cfg.autoSendEnabled }, null, 2));

  if (missing.length) {
    console.error('缺少必要配置，未写入: ' + missing.join(', '));
    process.exitCode = 1;
    return;
  }
  if (args.dryRun) {
    console.log('dry-run：未写入任何文件。去掉了 --dry-run 后才会写配置。');
    return;
  }
  if (backupFile) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.copyFileSync(CONFIG, backupFile);
    console.log('已备份: ' + backupFile);
  }
  writeAtomic(CONFIG, cfg);
  console.log('已写入: ' + CONFIG);
  console.log('下一步: node 安装/doctor.mjs --json');
}

main();
