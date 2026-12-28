# Sorftime 全自动化工作流

把跨境电商卖家的一句话问题，变成一条命令跑完的报告：选品、Listing 诊断、广告、定价、备货、合规。
数据全部来自 Sorftime 接口，程序负责取数、算账、判定、留痕，报告落在 `out/`。

覆盖 Amazon / Walmart / TikTok Shop / Shopee / Temu 五个平台，外加 1688 货源、Reddit / Quora 需求和专利检索。
> 这份 README 讲怎么跑起来；判断口径和开发约定见 `AGENTS.md` 与 `docs/`。

## 零、第一次用

1. 装 Node.js（版本见 `.nvmrc`），运行 `npm ci`。
2. 运行 `node selection-engine/programs/setup.mjs`（0 积分）：检查环境，按大白话告诉你还缺什么、Sorftime 秘钥去哪拿、本地模型/云端 AI 怎么选。
3. 先看能力不花钱：`node selection-engine/programs/run.mjs --menu`；看日常一轮预计花多少：`node selection-engine/programs/daily.mjs --dry`。
4. 蓝海/选品跑完会自动在运行目录生成 `report.html`（单文件、双击浏览器打开）；已有结果可补生成：`node selection-engine/programs/html-report.mjs <运行目录>`。

更完整的白话说明见 [新用户先读](docs/新用户先读.md)。

## 一、它是什么

- **14 个环节 + 57 个数据面 + 38 个选品预设**，收敛成 **6 个程序**，统一入口 `run.mjs`。

| 程序 | 干什么 |
| --- | --- |
| `blueocean` | 隐赚指数蓝海选品主线（只跑 Amazon US/GB/DE） |
| `select` | 通用选品：方向词 → 细分类目 → 拉榜 → 判品 → 深挖 → 记账 |
| `stage` | 环节剧本：给一个商品跑某个环节的判据线 |
| `dive` | 单品深挖：成本 / 需求 / 同款 / 对手 / 专利 / 带货 / 备货 |
| `market` | 市场体检：各类数据面 |
| `brief` | 日报看板：每天采快照，出日报与跨平台对比 |

每条工作流指向哪个程序、带什么参数，以根目录的 `workflows.json` 为准。

## 二、准备什么

1. **Node.js**（见 `.nvmrc`）和 npm；装依赖 `npm ci`。
2. **Sorftime 凭证**：
   - MCP（主力，`https://mcp.sorftime.com/`）：从 `~/.codex/config.toml` 的 `[mcp_servers.sorftime.http_headers]` 读 `Authorization`；也可用 `SORFTIME_MCP_ENDPOINT` / `SORFTIME_MCP_AUTH` 覆盖。
   - sorftime-cli（补 Amazon 深度与批量）：全局装好 `sorftime`，凭证在 `~/.sorftime/config.json`；`SORFTIME_CLI_PROFILE` 改 profile，`SORFTIME_CLI_ENTRY` 改入口。
3. **可选：本地模型**（默认 `http://127.0.0.1:8081`，见 `docs/本地模型与云端补做.md`）。没起也能跑完，机械任务可交给 harness 里的 AI 或云端 OpenAI 兼容接口。
4. **可选：gitleaks**（仅 `npm run secrets:history` 用）。

## 三、怎么跑

所有命令都在仓库根执行。

### 先看目录（不花积分）

```bash
node selection-engine/programs/run.mjs --menu     # 14 个环节菜单
node selection-engine/programs/run.mjs --list     # 全部工作流（14 + 57 + 38）
node selection-engine/programs/run.mjs --help     # 6 个程序
```

### 日常跑一轮与心跳

```bash
node selection-engine/programs/daily.mjs --platform=amazon
node selection-engine/programs/daily.mjs --platform=walmart   # walmart / shopee / temu / tiktok
node selection-engine/programs/heartbeat.mjs                  # 每日心跳，默认不花积分
node selection-engine/programs/heartbeat.mjs --collect        # 另采各平台当天快照（花积分）
```

日常档只做初筛；算账单独跑：

```bash
node selection-engine/programs/run.mjs dive --id=<ASIN> --keyword="<主词>" --budget=500
```

### 蓝海主线与单个环节

```bash
node selection-engine/programs/blueocean.mjs --help   # 先看蓝海用法与参数（0 积分）
node selection-engine/programs/run.mjs blueocean --credit-budget=15000 --max=4000
node selection-engine/programs/run.mjs 2 --id=<ASIN>                       # Listing 全项诊断
node selection-engine/programs/run.mjs keyword --keyword="storage box"     # 数据面
```

占位参数必须换成真实词或编号，没给就报错，不会悄悄跑。花积分前先看预估，确认后再跑。
用卖家原话走路由（默认只出计划）：`node selection-engine/programs/route.mjs "帮我选品"`，加 `--run` 才发请求。

### 选品跑完之后

```bash
node selection-engine/audit/consolidate-picks.mjs <各轮输出目录>...
node selection-engine/audit/leads-pipeline.mjs --day=<日期>
node selection-engine/audit/track-picks.mjs --baseline
```

清单里过了初筛的只叫**线索**：只说明没被排除，拿货价、头程、关税、专利都还没核。

## 四、数据放在哪

| 东西 | 位置 | 说明 |
| --- | --- | --- |
| 报告 | `out/<程序>/<日期>/` | md / json / report.html；可重跑生成 |
| 原始留痕 | `demo_raw/`、`demo_raw.jsonl` | 报告数字溯源证据，不要删、不进 git |
| 调用台账 | `out/audit/call-ledger.jsonl` | 每次调用用量与消耗 |
| 缓存 | `out/cache/`、`out/local-cache/` | 共享取数缓存可保留；`.run-*`/`.fresh` 会自动清 |
| 备份 | `out/backup/snapshots/` | 心跳自动做，默认保留最近 14 份 |

详见 [docs/数据保留与归档.md](docs/数据保留与归档.md)。

## 五、测试与检查（不花积分）

```bash
npm test              # 全量离线测试
npm run lint          # ESLint
npm run format:check  # Prettier 差异检查
npm run typecheck     # 核心模块类型检查
```

测试一律离线：`tests/_offline.mjs` 把留痕、台账和缓存指到临时目录，用假 MCP 端点；不发真实请求、不起真实 CLI。

## 六、边界

- 结果只是数据整理和判断参考，不构成盈利承诺或专业意见；选什么、做不做由自己决定。
- 专利 / FTO 输出是检索和初筛底稿，不是法律意见；采购、开模前按需做正式 FTO 或咨询律师。
- 报告里的“缺 / 待核 / 估算 / 未检出”请按原样理解，不要当成确定结论。

判断口径与规则见 [AGENTS.md](AGENTS.md)、[docs/选品铁律-详细.md](docs/选品铁律-详细.md)、[docs/程序约束-详细.md](docs/程序约束-详细.md)。

## 许可

MIT，见 [LICENSE](LICENSE)。
