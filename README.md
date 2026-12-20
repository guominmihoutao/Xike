# 自我意识系统（Self-Awareness）v0.1

一个本地运行的“伪自我意识”组件：定时醒来、产生念头、自由联想、反思、生成意图，并在满足条件时通过适配器发送消息。

> **来源与风险提示**
>
> 本项目由 **DeepSeek-V4.1-Flash** 主编写。
> 使用前请自行或交给 AI 审查/判断，尤其是桥接适配、权限、自动发送和本机数据安全部分。
> 该说明是来源与风险提示，不构成任何担保。

---

## 1. 它做什么

- 每隔 60~80 分钟随机醒来
- 生成 1~2 条念头
- 在接话、回味、自由联想、反思之间切换
- 必要时生成一条 `intent`
- 通过适配器发送给主人
- 保留日志、控制台和回退能力

它**不是**真正的意识，也不是实时运行的系统。

## 2. 依赖

v0.1 需要：

1. Node.js 20+
2. 一个 DSH 运行时，以及可用的 `dsh-client.js`
3. 一个聊天网关适配器

当前代码的模型 provider 固定为 `deepseek-official`；换成其他 provider 需要修改代码。

仓库只提供一个参考适配器：

```text
qq-bridge-snowluma
```

其他网关（例如微信）**不提供现成适配器**。需要按 `接口/` 里的接口自行实现。

如果你没有 DSH 或受支持的网关，可以先只安装控制台/自我意识核心，但自动发送不可用。

## 3. 快速开始

```bash
# 1. 进入项目目录
cd 自我意识

# 2. 复制配置
cp mind-config.example.json mind-config.json
cp console-config.example.json console-config.json

# 3. 编辑 mind-config.json
#    - ownerKey
#    - adapter.consoleTokenPath / ADAPTER_TOKEN
#    - dsh.clientPath
#    - dsh.bridgeConfig
#    - chat.incomingDirs

# 4. 检查一次
node mind.mjs --once

# 5. 启动
node mind.mjs

# 6. 另开终端启动控制台
node console/mind-console.mjs
```

控制台默认：

```text
http://127.0.0.1:3198/
```

## 4. 配置

`mind-config.json` 的关键字段：

```json
{
  "ownerKey": "private:YOUR_QQ",
  "autoSendEnabled": false,
  "adapter": {
    "type": "qq-bridge-snowluma",
    "bridgeUrl": "http://127.0.0.1:3100",
    "sendUrl": "http://127.0.0.1:3100/api/autonomy/send",
    "consoleTokenPath": "path/to/console-token"
  },
  "dsh": {
    "clientPath": "path/to/qq-bridge/src/dsh-client.js",
    "bridgeConfig": "path/to/qq-bridge/config.json"
  },
  "chat": {
    "incomingDirs": ["path/to/day-chat", "path/to/self-chat"]
  }
}
```

默认安全值：

```text
autoSendEnabled: false
```

只有你明确打开后才会真实发送。

## 5. 控制台

控制台默认不显示背景和图标。

可选配置 `console-config.json`：

```json
{
  "title": "自我意识控制台",
  "background": "",
  "icon": ""
}
```

把图片放进：

```text
console/assets/
```

例如：

```text
console/assets/background.jpg
console/assets/icon.png
```

然后：

```json
{
  "background": "background.jpg",
  "icon": "icon.png"
}
```

没有图片时使用默认渐变背景、无图标，不会出现破图。

## 6. 目录

```text
mind.mjs                 自我意识核心
mind-config.example.json 配置示例
console/                 控制台
console/assets/          用户自备图片（默认空）
接口/                    接口与适配器说明
data.example/            数据格式示例
```

## 7. 适配器

v0.1 提供：

```text
接口/qq-bridge-snowluma/
```

其他网关需要实现 `接口/通用适配器接口.md` 中的接口。

**不提供微信适配器**；微信用户需要自行实现，或者只使用控制台/自我意识核心。

### v0.1 的现实边界

- `mind.mjs` 目前直接读取 JSONL 聊天记录，并直接 POST `sendUrl`。
- `通用适配器接口.md` 是接口设计契约，**不是已经实现的插件加载机制**。
- 其他网关要么输出兼容的 JSONL 并提供 `sendUrl`，要么修改核心接入适配器。
- 自动发送的每日上限、冷却、静默检查由适配器/桥接端点负责；v0.1 核心不兜底这些限流。
- 参考路由文档里的限流只给了语义和片段，不是完整实现；接入其他网桥时必须补齐。

## 8. 数据与隐私

仓库不包含：

- 人格卡
- 记忆
- 日记
- 聊天记录
- self-chat
- 自用 self-model
- 自用日志
- 自用控制台素材
- QQ 账号/令牌/密钥

运行时数据默认写在项目目录，已被 `.gitignore` 排除。

## 9. 回退

- `autoSendEnabled: false`：停止自动发送
- `autonomy.json` 的 `enabled: false`：暂停自我意识
- 停止 `mind.mjs`：停止念头/意图
- 停止 `console/mind-console.mjs`：只停控制台

## 10. 已知限制

- v0.1 只提供 `qq-bridge-snowluma` 参考适配器；通用接口尚未做成插件加载器
- 仍依赖 DSH 会话/模型运行时；provider 目前固定为 `deepseek-official`
- 自动发送的每日上限、冷却、静默由桥接端点负责，核心不兜底
- 桥接路由文档是参考实现，不是完整可直接运行的桥接代码
- `dryRun`、`adapter.type` 目前是预留配置，不参与核心逻辑；`activeUntil` 目前只写状态
- `intentDryRun: false` 会停止记录 intent，并不只是“停止发送”；发送开关是 `autoSendEnabled`
- 没有自动化测试/CI
- `self-model`、人格卡、记忆、日记由使用者自行准备
- 不包含自动安装 DSH、QQ 网关或 SnowLuma 的能力
- 需要用户配置本机路径、端口和令牌
- 控制台默认只监听本机；写接口有同源校验，但没有内置多用户鉴权

## 11. 许可证

本项目采用 **MIT License**，见 [LICENSE](LICENSE)。

## 12. 让 AI 帮忙安装

仓库提供：

```text
AGENT_INSTALL.md
安装/AGENTS.md
安装/INSTALL_MANIFEST.json
安装/doctor.mjs
```

推荐 AI 的第一步：

```bash
node 安装/doctor.mjs --json
```

它会只读检查 Node、配置、DSH、桥接、令牌和聊天目录，并给出缺什么、怎么补。

把仓库链接和其中的提示词交给支持本地文件/终端操作的 AI 即可。详细内容见 `AGENT_INSTALL.md`。

参考客户端：

```text
接口/qq-bridge-snowluma/client.mjs
```

用法见 `接口/qq-bridge-snowluma/README.md`。
来源提示：本项目在作者指导下由 DeepSeek-V4.1-Flash 主编写，使用前请自行或交给 AI 判断
