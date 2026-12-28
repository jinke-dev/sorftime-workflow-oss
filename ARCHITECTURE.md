# 项目架构

本项目是**本地运行的 Node.js 工作流仓库**：把卖家问题收敛成 14 个环节 / 57 个数据面 / 38 个预设，由 6 个程序取数、算账、判定、留痕并写出报告。
不是多租户 Web 服务，也不负责对外发布内容。运行状态在本机 `out/`、`demo_raw/`、`series/*/data/` 下；凭证只从用户环境或用户目录读取，不写入仓库。

## 分层

主调用方向：入口 → 数据/判断 → 运行时护栏 → 报告。

| 层 | 目录 | 责任 |
| --- | --- | --- |
| 入口与编排 | `selection-engine/programs/` | `run`、`route`、`daily`、`heartbeat` 和 6 个程序；参数校验、流程编排、汇总 |
| 数据接入 | `selection-engine/platforms/` | 各平台适配器；`core/` 放 MCP、CLI、额度守卫、缓存、本地模型和留痕 |
| 判断与计算 | `selection-engine/economics/`、`knowledge/`、`analyzers/`、`compliance/` | 费率、成本、阈值、领域知识、竞品/合规分析 |
| 运行底座 | `selection-engine/runtime/` | 追踪、状态检查点、图引擎、有界循环库 |
| 证据与维护 | `selection-engine/audit/` | 清单合并、计分牌、备份、留痕读取等 |
| 测试与安全 | `selection-engine/tests/`、`scripts/security/` | 离线回归与密钥扫描 |

## 一次数据调用的路径

1. 卖家的话经 `ask.json` 或 `route.mjs` 变成结构化计划；缺参数在计划里问，不靠猜。
2. 程序先 `startRun`。自动取数只走 `guardedCall`（MCP）或 `cliCall`（CLI）：额度/调用上限、重试、原始留痕和调用台账在出口统一做。
3. 原始返回写入 `demo_raw/`（大响应可落 `series/*/data/raw/` 并以 `rawRef` + `sha256` 指向）；消耗写入 `out/audit/call-ledger.jsonl`。
4. 运行事件写入 `out/audit/traces/<runId>.jsonl`；正常/异常退出都会补终态。
5. 报告写到 `out/<程序>/<日期>/`；需要人工批准的活动可落 `waiting_approval` 状态后续跑。

## 不可破坏的约束

- 自动取数必须从 `guardedCall` 或 `cliCall` 走；绕过额度、留痕、记账是屏障缺陷。`tests/guardrails.test.mjs` 会扫裸调与绕过 CLI 出口。
- 数字纪律：市场数字只认 Sorftime 接口；缺数写“缺 / 待核”，不补 0；阈值区分平台规则、行业口径和自定线。
- 测试一律离线：用 `tests/_offline.mjs`；不要在测试里起真实 `sorftime` 命令。
- 新增命令行参数先登记进 `programs/catalog.mjs`；改映射记录结构把 `platforms/core/response-cache.mjs` 的 `CACHE_SCHEMA` +1。
- 凭证和 webhook 地址不打印、不写日志、不进仓库；备份不收凭证。
- 状态格式变更要有迁移或兼容处理（例：`audit/raw-log-migrate.mjs`）。
- `blueocean` 候选资格只有一个最终出口（`programs/blueocean/qualification.mjs`）：硬门通过先发本进程准入凭证，没凭证不得进入单品付费核查；最终名单逐个断言。淘汰品（`eliminated=true`）直接 rejected。
- `blueocean` 开工前过无进展重复试验闸（`runtime/progress-ledger.mjs`）：同方案上一轮 0 合格或未收尾，在 `startRun`/任何调用前退出；重试要换方案或写 `--new-evidence`。

## 运行与维护

- 心跳命令：`node selection-engine/programs/heartbeat.mjs`；默认 0 积分，含知识库自检、快照新鲜度、记分牌提醒、日报和本地数据快照。
- 知识库新鲜度：`node selection-engine/knowledge/freshness.mjs`；每年 8 月复核 `planning-lead-times.mjs` 的入仓截止实例。
- 备份：`node selection-engine/audit/backup.mjs --status|--run|--verify`；默认保留最近 14 份。
- 测试与检查：`npm test`、`npm run lint`、`npm run typecheck`。
