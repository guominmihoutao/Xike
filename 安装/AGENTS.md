# AGENTS.md — AI 安装契约

这是给 AI 执行者看的安装流程，不是给普通用户的宣传文档。

项目版本：v0.1
入口：`安装/doctor.mjs`、`INSTALL.md`、`README.md`

---

## 1. 固定顺序

```text
1. 阅读 README.md、INSTALL.md、安装/INSTALL_MANIFEST.json、COMPATIBILITY.md
2. 运行 node 安装/doctor.mjs --json
3. 根据 doctor 的结果，只修可确认的缺项
4. 需要用户提供的信息，先问用户
5. 生成/修改 mind-config.json 前先备份，并先用 setup --dry-run 预览
6. 运行 node 安装/setup.mjs
7. 运行 node 安装/verify.mjs --no-console（先验证核心）
8. 运行 node 安装/verify.mjs（验证控制台）
9. 默认 autoSendEnabled=false
10. 只有用户明确同意，才允许开启自动发送
```

如果仓库中存在以下脚本，按顺序执行：

```text
安装/setup.mjs
安装/verify.mjs
```

这两个脚本的 `scripts/` 路径只是兼容入口：

```text
scripts/doctor.mjs
scripts/setup.mjs
scripts/verify.mjs
```

v0.1 当前已实现 doctor、setup、verify；如果某个脚本不存在，**不要假装执行过**。

---

## 2. 必须先问用户的问题

以下信息无法可靠推断，必须询问：

```text
1. 主人的 QQ 私聊 key（例如 private:YOUR_QQ）
2. DSH 的 dsh-client.js 路径
3. DSH 的配置路径，或 DSH baseUrl
4. 聊天数据目录（day-*.jsonl 和 self-chat）
5. 是否已有 / 允许配置 qq-bridge 的 /api/autonomy/send
6. 是否允许自动发送（默认不允许）
7. 是否要导入自己的自我认知/人格文件（可选）
```

如果用户要导入人格文件：

```text
先备份原文件
不覆盖已有 self-model，除非用户明确同意
必须是 JSON，字段见 self-model.example.json
通过 selfModelPath 或 SELF_MODEL_PATH 指定
标记卡不能直接读取时，先转换，不要猜字段
```

不要问已经能从仓库或 doctor 输出确定的事实。

---

## 3. 可以自动推断的内容

```text
当前项目根目录
Node 版本与平台
README / INSTALL / 配置模板的位置
console/assets 是否存在
mind.pid 是否存在且进程是否存活
配置文件中的非敏感路径
```

---

## 4. 一律不允许

```text
打印 token、Cookie、密钥、QQ 账号密码
覆盖已有 memory.json、人格卡、日记、self-chat
未经用户确认修改现有 qq-bridge 文件
擅自把 console 监听地址改为 0.0.0.0
未经限流验证开启 autoSendEnabled
把真实聊天记录/日志提交到 Git
把 token 写进仓库配置文件
```

---

## 5. 停止条件

遇到以下情况必须停下来，向用户报告，不要猜：

```text
Node < 20
找不到 mind-config.json 且用户无法提供必要信息
找不到 dsh-client.js
DSH 不可达
桥接 /api/health 不可达
桥接没有 /api/autonomy/send：
  如果用户明确同意接入，可以按 接口/qq-bridge-snowluma/autonomy-route.mjs 接线；
  接线前必须备份、检查桥接版本，并运行 verify；
  如果用户没有同意，或版本/函数不明确，停止并报告
ownerKey 与聊天数据 key 不匹配
用户没有明确同意修改桥接
用户没有明确同意开启自动发送
```

---

## 6. 适配器处理

当前只提供：

```text
接口/qq-bridge-snowluma/
```

如果用户使用其他网关：

```text
1. 说明仓库只提供 qq-bridge-snowluma 参考适配器
2. 让用户确认是否允许自行实现适配器
3. 不猜桥接内部函数名
4. 不擅自改动其他网关代码
5. 没有适配器时，可以只启用念头/控制台，不启用发送
```

---

## 7. 安装完成后的报告格式

AI 必须报告：

```text
已启用：
- 自我意识核心
- 控制台
- 自动发送（开启/关闭）

未启用/未配置：
- ...

检查结果：
- doctor: X OK / Y WARN / Z FAIL
- mind.mjs --status: ...
- 控制台: ...

配置位置：
- ...

回退方式：
- autoSendEnabled=false
- autonomy.json enabled=false
- 停止 mind.mjs
```

---

## 8. 最重要的安全默认值

```text
autoSendEnabled: false
console host: 127.0.0.1
不写记忆
不写人格
不打印 token
```

用户没有明确说“可以自动发消息”之前，不要打开自动发送。
