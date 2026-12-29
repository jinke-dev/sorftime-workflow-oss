# Sorftime 全自动化工作流

把跨境卖家的一句话问题，变成一条能跑完、能看懂、能追溯的报告。覆盖 Amazon / Walmart / TikTok Shop / Shopee / Temu，外加 1688、Reddit/Quora 与专利检索。
环节目录以仓库根 `workflows.json` 为准（14 个环节 + 57 个数据面 + 38 个选品预设，统一收敛成 6 个程序）。对话过程要清晰、可展示；对用户先给结论、短句、多用表格。

## 第一次用

1. `npm ci`（Node 版本见 `.nvmrc`）。
2. `node selection-engine/programs/setup.mjs`：0 积分检查环境，大白话说明 Sorftime 秘钥去哪拿（sorftime.com 登录 → Sorftime Enterprise Solutions 中心 → 激活 MCP 服务）、本地模型/云端 AI 怎么选、积分怎么算。
3. 看菜单：`node selection-engine/programs/run.mjs --menu`；看一轮预估不花钱：`node selection-engine/programs/daily.mjs --dry`；可视化本地控制台（仅 `127.0.0.1`，可一键配 MCP/CLI 密钥、出计划、看报告与记分牌）：`npm run ui`。

**说话口径**：不承诺盈利，不写“保证选出品”，也不说“什么都做不了”——如实说这轮数据下没看到符合条件的、原因和缺什么。花积分前先说清预计用多少、花在哪、可能一个都选不出来（积分照扣），用户同意再跑。跑完说清实际调用/积分、token 口径和报告位置（蓝海/选品自动生成 `report.html`）。

## 硬边界（必须遵守）

1. **数字纪律**：市场数字只认 Sorftime 实时接口返回；引用带口径（站点/时间/样本量）；缺数据写“缺 / 待核”，不补 0、不编造。“接口没数据”不等于“没有”。行业基准先读 `selection-engine/knowledge/*.mjs`，不足再联网核实；只留判断本体与核实日期，不留外部链接或第三方名称。改方法论/判据前先查证并写 `AS_OF`。
2. **跑工作流用程序**：`node selection-engine/programs/run.mjs <环节号或key> [--参数]`，不手拼接口。新角度先在 `workflows.json` 登记并指向真实参数。
3. **数据出口**：自动取数只走 `guardedCall`（MCP）或 `cliCall`（CLI），第一次调用前必须 `startRun`。原始返回追加写入 `demo_raw/` 或 `demo_raw.jsonl`，调用记账写 `out/audit/call-ledger.jsonl`。雷区：直接裸调 `callTool`、绕过 `cliCall` 起 `sorftime` 进程。
4. **积分**：蓝海开跑前免费查余额；未显式给 `--credit-budget` 时按“余额 − 留 500”封顶，不够 500 不跑；`--max` 默认 4000；blueocean 不按 6000 固定线硬停，其他程序仍有 6000 安全线。花积分步骤先报预估上限，用户同意再跑。
5. **凭证不碰**：MCP Authorization 在 `~/.codex/config.toml`，CLI key 在 `~/.sorftime/config.json`；只读取发请求，不打印、不记录、不展示；不运行 `sorftime list`。
6. **测试离线**：`npm test` 必须全绿；测试用 `selection-engine/tests/_offline.mjs` 指到临时目录和假 MCP 端点，不发真实请求、不起真实 CLI。真实接口调用只在经批准的冒烟验证中做，并设调用上限。
7. **其他工程约定**：新增命令行参数登记进 `programs/catalog.mjs`；改映射记录结构把 `platforms/core/response-cache.mjs` 的 `CACHE_SCHEMA` +1；不把会随数据变化的数字写死进代码或文档。详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 六个程序

统一入口 `node selection-engine/programs/run.mjs <环节号或key>`；详细用法读 `docs/四个程序.md`，蓝海主线读 `docs/蓝海选品.md`，程序约束读 `docs/程序约束-详细.md`。

| 程序 | 用途 |
| --- | --- |
| `blueocean` | 隐赚指数选品主线，只跑 Amazon US/GB/DE；类目由隐赚榜反推，货只从榜来 |
| `select` | 通用选品：其余站点/平台只能走它；38 个预设 |
| `stage` | 环节剧本：给单个商品跑某环节的判据线 |
| `dive` | 单品深挖：成本 / 需求 / 同款 / 对手 / 专利 / 备货；Temu 全托管走供货价账 |
| `market` | 市场体检：只取数不下结论；含全球消费者偏好证据入口 |
| `brief` | 日报看板：采快照、出日报、跨平台对比 |

- 选品顺序：方向词 → 隐赚榜 → 品自带子类目归堆 → 用 `category_report` / `category_trend` / `category_search` 验类目 → 判品。
- `potential_product` 只有 US/GB/DE，必须带 `search_name`，无类目参数；隐赚指数是同品类相对值。`product_search` 按节点捞品是非隐赚货源，默认关。
- 日常初筛与算账分开：`daily.mjs` 只做初筛，加 `--deep` 直接拒绝；算账走 `leads-pipeline --dive=N` 或 `dive`。`heartbeat.mjs` 默认不花积分（心跳步骤；`--collect` 才采当天快照）。
- 全局消费者偏好：`run.mjs global-preference --term=<产品词> --definition=<定义> [--sites=...]`，先读 `docs/全球消费者偏好分析.md`。

## 候选等级与专利口径

- 候选等级只有 **A / B / C + 淘汰品**（2026-12-28 起）：`grade` 只数未解决真缺口与警示结论合计，A=0、B=1、C=2；合计 ≥3 项或红牌（如外观在权视觉判 A 高度相似）不再给等级，标为**淘汰品**（`letter=null`、`eliminated=true`），直接转 `rejected`，不进最终候选、不生成 FTO。警示结论每类至多算 1 项；不算提醒的结论只写定语。淘汰品不生成 FTO。
- 旧落盘 D 级只做兼容读取，新代码不再产生 D。1688 报价分级 A/B/C/D 是另一套口径，保持不变。
- 专利流程：关键词专利自动筛相关并核法律状态；强相关在权发明/实用新型自动读权利要求复核；外观图搜对最相关在权命中做视觉复核。结论带定语“不保证没有漏检、不是法律意见”。FTO triage 是底稿不是法律意见，采购/开模前按需做正式 FTO。

## 文档地图

| 要做什么 | 读哪份 |
| --- | --- |
| 新用户配置与话术 | [docs/新用户先读.md](docs/新用户先读.md) |
| 路由：14 个环节 | [docs/工作流总表.md](docs/工作流总表.md) / `run.mjs --menu` |
| 卖家的话编译成请求 | [docs/ask-schema.md](docs/ask-schema.md) |
| 六个程序用法 | [docs/四个程序.md](docs/四个程序.md) |
| 蓝海主线 | [docs/蓝海选品.md](docs/蓝海选品.md) / [docs/选品铁律-详细.md](docs/选品铁律-详细.md) |
| 程序规则与阈值 | [docs/程序约束-详细.md](docs/程序约束-详细.md) / [docs/选品判据-中小卖家.md](docs/选品判据-中小卖家.md) |
| 接口与参数 | [docs/接口速查.md](docs/接口速查.md) |
| 架构与分层 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| 改代码与测试 | [CONTRIBUTING.md](CONTRIBUTING.md) |
| 凭证与安全 | [SECURITY.md](SECURITY.md) |
| 数据放哪 / 怎么留 | [docs/数据保留与归档.md](docs/数据保留与归档.md) |

## 常用命令

```bash
node selection-engine/programs/setup.mjs                 # 0 积分环境自检
node selection-engine/programs/run.mjs --menu            # 环节菜单
node selection-engine/programs/daily.mjs --dry
node selection-engine/programs/daily.mjs --platform=amazon
node selection-engine/programs/heartbeat.mjs             # 每日心跳（默认 0 积分）
node selection-engine/programs/blueocean.mjs --help      # 蓝海用法与参数（0 积分）
npm run ui                                               # 本地可视化指挥舱（仅 127.0.0.1）
node selection-engine/audit/track-picks.mjs --outcome --asin=<ASIN> --stage=sampling   # 记分牌真实结果登记（0 积分）
npm test && npm run lint && npm run typecheck
```
