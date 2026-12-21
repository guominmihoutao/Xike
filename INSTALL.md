# 安装说明

## 1. 环境

- Node.js 20+
- DSH 运行时
- 一个聊天网关适配器

v0.1 只带参考适配器：

```text
接口/qq-bridge-snowluma
```

它依赖已有的 qq-bridge + SnowLuma。没有这两个组件时，请只使用控制台/自我意识核心，或自行实现接口。

## 2. 复制配置

```text
mind-config.example.json -> mind-config.json
console-config.example.json -> console-config.json
```

## 3. 修改 mind-config.json

至少需要配置：

```json
{
  "ownerKey": "private:YOUR_QQ",
  "dsh": {
    "clientPath": "你的 dsh-client.js 路径",
    "bridgeConfig": "你的 qq-bridge/config.json 路径"
  },
  "adapter": {
    "bridgeUrl": "http://127.0.0.1:3100",
    "sendUrl": "http://127.0.0.1:3100/api/autonomy/send",
    "consoleTokenPath": "你的 qq-bridge/state/console-token 路径"
  },
  "chat": {
    "incomingDirs": [
      "你的 day-*.jsonl 目录",
      "你的 self-chat 目录"
    ]
  }
}
```

如果不想把令牌写进配置文件，可设置环境变量：

```text
ADAPTER_TOKEN
```

## 4. 首次启动

```bash
node mind.mjs --status
node mind.mjs --once
```

默认 `autoSendEnabled: false`，第一次只会记录，不会真实发送。

确认无误后，再改为：

```json
{ "autoSendEnabled": true, "autoSendMaxPerDay": 1 }
```

## 5. 控制台

```bash
node console/mind-console.mjs
```

默认地址：

```text
http://127.0.0.1:3198/
```

可通过 `CONSOLE_PORT` 或 `console-config.json` 的 `port` 改变端口；优先级为 `CONSOLE_PORT` → `console-config.json` → 3198。

## 6. 可选背景和图标

默认不带背景和图标。

在 `console/assets/` 放入：

```text
background.jpg
icon.png
```

然后编辑 `console-config.json`：

```json
{
  "background": "background.jpg",
  "icon": "icon.png"
}
```

图片版权由使用者负责。

## 7. 自定义自我认知

默认使用：

```text
self-model.json
```

如果要导入自己的自我认知文件，可编辑 `mind-config.json`：

```json
{ "selfModelPath": "path/to/your-self-model.json" }
```

也可以设置环境变量 `SELF_MODEL_PATH`；优先级为：

```text
SELF_MODEL_PATH → mind-config.json 的 selfModelPath → self-model.json
```

格式参考：

```text
self-model.example.json
```

该文件必须是 JSON；Markdown 人格卡需要先转换。

## 8. 验证

```text
1. mind.mjs --once 能生成念头
2. 控制台能看到日志
3. autoSendEnabled=false 时不发送
4. 打开自动发送后，只有满足条件才发送
5. 发送成功后 self-chat 有记录
```

## 9. 停止

- 停 mind：Ctrl+C 或结束 node 进程
- 停控制台：Ctrl+C
- 暂停自主意识：`autonomy.json` 设置 `enabled: false`

## 10. 适用网关

- 提供参考适配器：qq-bridge + SnowLuma
- 其他网关：按 `接口/` 自行实现
- 微信：仓库不提供现成适配器，请勿假定可直接运行

## 11. 安全与限流

- 控制台默认只监听 `127.0.0.1`
- 控制台 POST 写接口会检查同源，拒绝跨站浏览器请求
- v0.1 核心不会自行执行每日条数、冷却、静默和去重检查
- 这些检查必须由桥接适配器实现
- `接口/qq-bridge-snowluma/autonomy-route.mjs` 提供带检查的端点处理器，但仍需按桥接版本注入依赖并接线
- 参考路由文档中的片段不是完整实现
- 不要在公开配置中写 token
- 不要在未确认适配器限流前开启 `autoSendEnabled`
