# 兼容性说明

## 开发与验证环境

```text
Node.js: 24.21.0（要求 >=20）
平台: Windows
DSH: 开发时使用 0.2.1-rc.3 风格接口
桥接: 作者本地的 qq-bridge + SnowLuma 版本
```

项目主要依赖的是 `dsh-client.js` 暴露的：

```text
NodeApiClient
unwrap
createTurnCollector
sessions / events.mux 等接口
```

不同 DSH 版本若改了这些内部 API，核心可能直接报错。

## 已知可用的参考路径

```text
DSH + qq-bridge + SnowLuma
/ api/autonomy/send
```

`/api/autonomy/send` **不是所有 qq-bridge 版本自带的**，需要用户按 `接口/` 接入。

## 如何检查自己的版本

```bash
node --version
```

DSH、qq-bridge、SnowLuma 的版本请查看各自目录或启动日志。

## 未知版本策略

未知版本时：

```text
先运行 node 安装/doctor.mjs --json
再运行 node 安装/verify.mjs
保持 autoSendEnabled=false
不要直接开启自动发送
不要假设桥接有 /api/autonomy/send
```

## 适配范围

| 组件 | 状态 |
|---|---|
| Node 20+ | 支持 |
| Windows | 已实测 |
| macOS / Linux | 未实测，核心理论可运行，启动脚本需另写 |
| DSH 0.2.1-rc.3 风格接口 | 开发时使用 |
| 其他 DSH 版本 | 需要验证 |
| qq-bridge + SnowLuma 参考适配器 | 提供接口和参考实现，不等于所有版本都可直接接入 |
| 微信 / Telegram / 其他网关 | 未提供现成适配器 |

## 快速判断

如果 `doctor` 报：

```text
DSH 不可达
没有 /api/autonomy/send
dsh-client.js 不存在
```

不要继续尝试发送；先把环境补齐。
