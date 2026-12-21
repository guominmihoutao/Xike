# 给 AI 的安装提示词

把仓库链接和下面这段提示词交给支持本地文件/终端操作的 AI：

```text
请阅读仓库的 README.md、INSTALL.md 和 安装/AGENTS.md，
按里面的步骤帮我安装这个自我意识项目。

先运行 node 安装/doctor.mjs --json，再按 doctor 的结果处理缺项；
需要写配置时先用 node 安装/setup.mjs --dry-run 预览，
确认后运行 node 安装/setup.mjs，最后运行 node 安装/verify.mjs。

要求：
1. 先检查我是否已有 Node.js、DSH、qq-bridge 和 self-chat。
2. 默认不要开启自动发送，不要写长期记忆，不要修改我的人格卡。
3. 先复制配置模板，再询问我：数据目录、QQ 主人 key、DSH 路径、桥接地址。
4. 找不到兼容的桥接或 DSH 时停下来告诉我，不要猜，不要乱改我的现有聊天系统。
5. 安装前先备份；不要覆盖我已有的记忆、日记、人格和配置。
6. 只使用仓库提供的脚本和文档；安装完成后运行验证步骤。
7. 如果我要导入自己的自我认知/人格文件，先备份，不要覆盖现有文件；通过 selfModelPath 或 SELF_MODEL_PATH 指定。
7. 明确告诉我哪些功能已启用、哪些适配器没有安装。
```

## 安装停止条件

AI 遇到以下情况应停止，不要继续：

```text
找不到 Node
找不到 dsh-client.js
找不到 DSH 配置
找不到 qq-bridge 配置
桥接版本不兼容
数据目录不存在且无法创建
用户没有明确确认
```

## 安装后的验证

AI 应运行：

```bash
node mind.mjs --once
node mind.mjs --status
node console/mind-console.mjs
```

并确认：

```text
1. 念头写入成功
2. 控制台可打开
3. autoSendEnabled=false 时不发送
4. 自动发送开启后，只有符合条件才发送
5. 发送成功后 self-chat 有记录
```

## 不要做的事

```text
不要覆盖已有 self-model
不要写 memory.json
不要改人格卡
不要改现有聊天上下文
不要默认开启自动发送
不要修改不属于本项目的桥接文件
```

## 适配器

本项目只带 `qq-bridge-snowluma` 参考适配器。

如果用户使用微信或其他网关：

```text
没有适配器
→ 告知用户需要按 接口/ 自行实现
→ 可以只安装控制台/自我意识核心，不启用发送
```
