# 变更记录

## [未发布] — 2026-12-30

### 1688 规格核价、记分牌真实结果与本地指挥舱
- 加固 1688 规格/套数对齐：`quote-fit.mjs` 新增显式单位件数提取、`isKitProduct` 与 `inferQuoteBasis`（区分单颗引流价与整套价），`b-grade.mjs` 拦截多件装 `<¥1` 引流价与 `>15` 倍价差并先做件数/材质筛选，`landed.mjs` 避免整套价重复乘件数，`quote-grade.mjs` 标 C 级引流低价。
- 新增真实业务结果积累框架（`scoreboard-outcomes.mjs` + `track-picks.mjs --outcome`）：跟踪 `watching → sampling → ordered → listed → profitable / breakeven / loss / abandoned`，缺值保留 `null` 不补 `0`，闭环样本 `<5` 条时诚实写“样本不足”、不算虚假胜率。
- 新增零运行时依赖的本地可视化指挥舱（`npm run ui`，仅绑 `127.0.0.1`，CSRF + Origin + Host + 路径穿越防护）：提供深/浅双主题与交互式星图 Canvas、一键配置 Sorftime MCP / CLI / 云端 AI 密钥（`0600` 权限、绝不回显）、0 积分大白话出计划、2 步预算确认与 SSE 实时日志启动台、隔离沙箱报告中心与记分牌结果录入。

### 平台口径与诚实度校准
- 按真实 Sorftime MCP / CLI 能力极限校准全流程：GB/DE 蓝海如实告警无广告转化率并跳过 USPTO（提示改查 EUIPO / DPMA），`select` 站点能力与非美准入按真实数据开关、去掉隐藏反向截断，US 专属税号/费用限定 `amazon + US`。
- 重建诚实环节剧本：证据不足（如环节 12 仅给关键词未查专利）如实判`待核`，不再伪造通过。
- `daily` 拒绝重型算账参数；`brief` 的 Temu 标 `top10` 口径；`heartbeat`、`dive`、`market` / `global-preference`、回测与分析器修正空值/哨兵与缺口诚实度。

### 入口、本地 AI 与报告加固
- 修复入口参数/布尔解析、`￥` 人民币识别、`safeDecode`；补齐 `sellerSenseInput` 复审标记与空白标题对齐。
- `askLocal` / `askCloudApi` 重试附带上一轮 `assistant` 回复、缓存命中清零 token/耗时、损坏缓存安全回退；`runtime/state` 检查点脱敏不再截断长文本/深层对象；`blueocean.json` 实报本地/云端 token 统计；修复 HTML 报告与汇总页排序/标题闭合问题。
- `workflows.json` 补齐 94/95 号别名并重新生成 `docs/工作流总表.md`；从 `catalog.mjs` 拆出 `catalog-flags.mjs` 控制单文件体积（保持零上帝文件）。
- 补充 `.gitattributes`（规范 LF / cmd CRLF），并重写 `README.md` 精确列出能力边界、平台矩阵、全量功能清单与不做的事。

## [未发布] — 2026-12-28

### 选品口径
- 取消 D 级，改为「淘汰品」：真缺口 + 警示结论合计 ≥3 项或红牌不再给候选字母等级，直接 `rejected`，不进最终候选、不生成 FTO。候选等级只剩 A / B / C（0 / 1 / 2 项）。
- 旧落盘 D 级只做兼容读取；1688 报价分级 A/B/C/D 保持不变。
- 核价未核实（B 级参考报价 `QUOTE_B_GRADE`）不再计入「要留意」项数、不进 `conclusions/warnings`，只放 `grade.reminders` 作提醒（与 1688 库存 0 同口径，不影响 A/B/C 等级与淘汰品判定）。

### 成本与效率
- 跨轮复用 `--reuse-days`（默认 7 天，0 = 关闭）：隐赚榜同参数、商品详情同 ASIN、已深查结论（通过/被拒）在窗口内复用（0 积分重核）；规则指纹变化或待核（manual）不复用，并在 `blueocean.json.cacheReuse/reuse` 与报告「质量与完整度」卡留痕。
- 目标候选数 → 积分反推：按本地最近同站点轮次折算「要 N 个候选」所需积分与行榜/方向词/过门/深查规模（0 积分，不写死系数，没样本返回空）；计划页「按目标数反推」、`planFromAsk.wantEstimate` 与蓝海启动日志都会打印；卖家没说数量时计划先问「要选几个候选品？」。

### 工程简化
- 移除独立 Code Review 强制流程、评审记录、发布闸门、变异测试、fuzz、备份损坏演练、OTel 导出、模块健康门禁、覆盖率底线、运行册和本地 CI 镜像脚本。
- npm scripts 收敛为 test / setup / report:html / lint / format / typecheck / secrets:history。
- 文档只保留操作手册与核心规则；历史复盘、ADR、过程记录与生成型大矩阵移出仓库。
- 拆掉 `platforms/core` 与 `run ↔ route` 两处循环依赖（`budget.mjs` 拆出记账核心 `budget-core.mjs`，新增 `programs/dispatch.mjs`），合并 11 处重复代码块；不新增依赖或门禁。
- 修正文档里 2 条跑不通的 `blueocean --dry` 命令，合并同义验真命令（25 → 12 条），清掉已移除的发布闸门/运行册引用。

## [1.3.0] — 2026-12-26

积分口径审计修订：开跑前余额预检与预算封顶、`--max` 默认 4000、子体月销趋势后移、外观专利默认核 3 件、预算余额差校准、报告头 1688 报价等级摘要。

## [1.2.0] — 2026-12-25

公开版本：14 个环节 + 57 个数据面 + 38 个选品预设 + 6 个程序；证据优先报告；离线优先（`--dry` / `--menu` 零积分预览）。
