# qq-bridge-snowluma 参考适配器

这是 v0.1 提供的参考适配器，不是唯一选择。

## 依赖

```text
DSH
qq-bridge
SnowLuma
```

它读取 qq-bridge 的配置、状态和 `dsh-client.js`。

## 需要的桥接端点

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

响应：

```json
{ "ok": true, "sent": true }
```

或：

```json
{ "ok": false, "reason": "quiet", "error": "..." }
```

## 桥接端必须检查

```text
autoSendEnabled
key 是否为主人
文本非空且 <= 500 字
没有未读
距离主人最后一条消息 >= silence
会话不忙
网关在线
今日发送 < 每日上限
距离上一条自动发送 >= cooldown
intent 未过期
intentId 未重复
```

## 发送后

```text
原文交给已有发送函数
不修改文本
写 self-chat
写 autonomy-sent 计数
写 lastAiReplyAt / lastActionAt
```

## 和桥接 proactive 的关系

如果桥接自己也有 proactive：

```text
主人会话：自我意识接管时跳过桥接 proactive
其他会话：保持原样
```

不要两个系统同时对同一个主人会话主动发消息。

## 参考实现

本目录提供：

```text
autonomy-route.mjs       可注入依赖的发送端点处理器
autonomy-route.test.mjs  用 mock 验证拒绝条件和状态
```

运行测试：

```bash
node 接口/qq-bridge-snowluma/autonomy-route.test.mjs
```

## 参考客户端

本目录提供：

```text
client.mjs
```

调用健康检查：

```bash
node client.mjs health --bridge http://127.0.0.1:3100 --token-file path/to/token
```

发送一条测试：

```bash
node client.mjs send --bridge http://127.0.0.1:3100 --token-file path/to/token \
  --key private:YOUR_QQ --intent-id test-1 --text "测试消息"
```

也可以作为模块：

```js
import { health, sendIntent } from './client.mjs';
```

注意：客户端不判断静默/冷却/每日上限；这些必须由桥接端点和核心逻辑控制。

## 注意

- 这个适配器依赖本项目的接口实现；不是所有 qq-bridge 版本都自带 `/api/autonomy/send`
- 没有该端点的用户需要按 `接口/README.md` 添加，或改用其他适配器
- 不要把桥接令牌写进公开配置
