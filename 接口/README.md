# 接口

这个文件夹放“自我意识核心”和聊天网关之间的接口说明。

v0.1 提供一个参考 adapter：

```text
接口/qq-bridge-snowluma/
```

它对接：

```text
DSH + qq-bridge + SnowLuma
```

其他网关需要按 `通用适配器接口.md` 自行实现。

## 1. 核心发给网关的东西

核心只产生：

```json
{
  "id": "intent-...",
  "text": "想说的话",
  "reason": "为什么想说",
  "mode": "free",
  "at": 1790000000000
}
```

核心不直接操作 QQ、微信或 SnowLuma。

## 2. 网关需要提供的能力

一个 adapter 至少需要：

```text
health()                  网关是否可用
getOwnerKey()             主人标识
getRecentMessages(limit)  最近聊天
getConversationState()    是否活跃/静默/未读
sendIntent(intent)        发送并返回回执
recordSelfChat(intent)    记录已发送消息
isQuiet()                 是否适合发送
```

具体字段见 `通用适配器接口.md`。

## 3. 参考 HTTP 接口

本项目的 `mind.mjs` 当前通过一个本地 HTTP 端点发送：

```text
POST /api/autonomy/send
```

请求：

```json
{
  "key": "private:YOUR_QQ",
  "intentId": "intent-...",
  "text": "原文"
}
```

成功：

```json
{
  "ok": true,
  "sent": true
}
```

重复：

```json
{
  "ok": true,
  "skipped": true,
  "reason": "duplicate"
}
```

被拦住：

```json
{
  "ok": false,
  "reason": "quiet|busy|offline|cooldown|limit|disabled",
  "error": "..."
}
```

网关必须：

- 只允许主人
- 不改原文
- 检查静默/忙碌/离线/限频
- 发送成功才返回 `ok: true`
- 写回 self-chat
- 使用 intentId 去重

## 4. 其他网关

如果你使用：

- OneBot
- 其他 QQ 框架
- 微信
- Telegram
- 自定义网关

请实现同一接口，或在你的 adapter 中把 `sendIntent` 转成对应平台 API。

仓库**不提供**微信适配器，也不保证任意网关都能直接使用。

### v0.1 说明

当前 `mind.mjs` 是直接读 JSONL 并 POST `sendUrl`；通用接口是契约，不是已完成的插件加载器。其他网关要么实现兼容的 JSONL + `/api/autonomy/send`，要么修改核心代码。


## 5. 可运行参考客户端

`接口/qq-bridge-snowluma/client.mjs` 是可运行的客户端示例：

```bash
node client.mjs health --bridge http://127.0.0.1:3100 --token-file path/to/token
node client.mjs send --bridge http://127.0.0.1:3100 --token-file path/to/token \
  --key private:YOUR_QQ --intent-id test-1 --text "测试消息"
```

它只调用接口，不包含静默/冷却/上限判断；这些由桥接端点负责。
