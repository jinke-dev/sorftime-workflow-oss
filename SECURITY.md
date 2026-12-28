# 安全说明

## 报告问题

发现凭证泄露、供应链风险或可被滥用的漏洞时，不要开公开 issue 附带利用细节。用 GitHub 的私有漏洞报告入口（Security → Report a vulnerability）或直接联系仓库所有者。
报告里只写复现所需的最少信息；不要粘贴真实 API key、Cookie、MCP Authorization 或 webhook 地址。需要样例时用明显的假令牌。

## 凭证放在哪里

- Sorftime MCP 的 Authorization 在 `~/.codex/config.toml` 的 `[mcp_servers.sorftime.http_headers]`，或由 `SORFTIME_MCP_ENDPOINT` / `SORFTIME_MCP_AUTH` 覆盖。
- sorftime-cli 凭证在 `~/.sorftime/config.json`；本地/云端 AI 凭证在环境变量或 `~/.sorftime/ai.json`。
- 失败告警 webhook 只从 `SORFTIME_ALERT_WEBHOOK` 读取；按密钥对待，不进代码、日志、台账、文档或备份。
- 代码只按需读取凭证发请求；不打印、不写报告、不写留痕。不要运行会打印密钥前缀的命令。
- 备份范围不包含凭证；换机后凭证需要重新配置。

## 已有的安全控制

- `npm run secrets:history`：gitleaks 扫整个仓库和全部历史（CI 阻断）。
- CI 使用 `permissions: contents: read`、`npm ci`；数据调用默认走额度守卫并写留痕/台账。
- 测试离线且使用假 MCP 端点；`SORFTIME_OFFLINE=1` 下 CLI 通道直接拒绝，避免测试发真实请求。
- `selection-engine/tests/guardrails.test.mjs` 检查生产代码不绕过 `guardedCall` / `cliCall`、测试不跳过、无硬编码密钥。

## 已知限制

- 项目没有沙箱执行环境；本地脚本继承当前用户的文件与网络权限。真正的隔离靠运行环境/宿主。
- 默认备份与原数据通常在同一块盘，防误删/逻辑损坏但不防磁盘故障；需要离机副本时把备份 `--dir=` 指到另一块盘或受控同步盘。
- 依赖版本由 `package-lock.json` 固定，CI 用 `npm ci`；新增依赖前先确认必要性和维护状态。

## 事件处理顺序

1. 止损：撤销/轮换泄露的凭证，必要时暂停相关自动任务。
2. 保留证据：不要重写或清空原始留痕；用快照和调用台账查范围。
3. 修复：改代码并补离线回归测试；凭证曾进入历史时按轮换处理，不能只删当前文件。
4. 复盘：写清影响、恢复步骤、检测缺口和新增检查。
