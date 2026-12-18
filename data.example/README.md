# 数据目录示例

运行时数据不会随仓库提交。`mind.mjs` 默认把数据写在项目根目录，例如：

```text
mind-config.json
autonomy.json
state.json
budget.json
intents.jsonl
mind-log/
self-model.json
self-model.proposal.json
self-model.history.jsonl
data/
  chat/
    day-YYYY-MM-DD.jsonl
  self-chat/
    day-YYYY-MM-DD.jsonl
```

`chat.incomingDirs` 指向这些聊天目录。

## 聊天缓冲行格式

```json
{
  "key": "private:YOUR_QQ",
  "t": 1790000000000,
  "self": false,
  "owner": true,
  "sender": "对方",
  "text": "消息原文",
  "messageId": "..."
}
```

`t` 是毫秒时间戳，`key` 必须与 `ownerKey` 一致。

## self-chat

发送成功后由桥接适配器写入：

```json
{
  "key": "private:YOUR_QQ",
  "t": 1790000000000,
  "self": true,
  "owner": false,
  "sender": "我",
  "text": "她发出的原文",
  "source": "cike",
  "messageId": "..."
}
```

## 不要提交

```text
真实聊天
真实 self-chat
真实日记
真实记忆
真实日志
QQ 令牌
模型密钥
```
