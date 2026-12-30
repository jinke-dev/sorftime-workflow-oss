# Sorftime 全自动化工作流

> **把跨境电商卖家的一句话问题，变成可交互的本地指挥舱与可追溯报告。**
> 数据只认 Sorftime 实时接口返回，程序负责取数、算账、排雷、留痕和生成报告；缺什么直说 `缺 / 待核`，不补 0、不编造、不凑数。

![Node.js](https://img.shields.io/badge/Node.js-25.8.1-339933)
![Runtime%20Deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen)
![Local-First](https://img.shields.io/badge/architecture-local--first-0f172a)
![License](https://img.shields.io/badge/license-MIT-blue)

- **一行启动（0 积分，开箱即看 11 款实测严选样本与 7 份完整商业报告）**：`npm ci && npm run ui`
- **规模与结构**（唯一真相源：[workflows.json](workflows.json)）：**14 个环节 + 57 个数据面 + 38 个选品预设**，收敛成 **6 个程序**，统一入口 `selection-engine/programs/run.mjs`。另附 **95 条**老编号别名、**1 条**内置环节链（`asin-triage`）和 **1 个**人工复核技能（[skills/amazon-ip-review](skills/amazon-ip-review)）。
- **零运行时依赖**：纯 Node.js ESM（版本见 `.nvmrc`），无前端打包构建、无数据库、无后台常驻进程。
- **给读这份主页的 AI / 开发者**：本文只列本仓库**实际存在且已接线**的能力，未列出的功能本仓库没有。

---

## 界面实拍（0 积分开箱即见）

![指挥台：2×2 动态联动分析图与严选 A/B/C 商品表](docs/assets/cockpit-home.png)

| 6 页签分栏交互商业报告 | 50/50 专利附图与 FTO 核验抽屉 | 对话式 AI 配置助手 |
| :---: | :---: | :---: |
| ![6 页签分栏交互商业报告](docs/assets/cockpit-report.png) | ![50/50 专利附图与 FTO 核验抽屉](docs/assets/cockpit-patent-drawer.png) | ![对话式 AI 配置助手](docs/assets/cockpit-setup-ai.png) |
| 单品 KPI、交互式成本饼图与表格双向联动，可下载离线 HTML | 官方专利证件卡、AI 视觉判级与 Google Patents 一键直链 | 粘贴官网一键配置指令即配，支持硬件探测与 Harness 直连 |

> 以上截图均截取自全新空目录环境（0 积分、未配置任何密钥、内置 11 款脱敏官方实测样本），本地运行 `npm ci && npm run ui` 所见即所得。

---

## 一、能力边界总览（做什么 / 明确不做什么）

| 维度 | 真实具备的能力 | 明确没有 / 不做的事 |
| --- | --- | --- |
| 运行形态 | 本地命令行（CLI）工具集 + 单机本地可视化指挥舱（`npm run ui`，仅绑 `127.0.0.1:3848`、CSRF + Origin 校验、无外网 CDN 依赖） | **不是** 托管 SaaS / 公网 Web 服务、多用户后台、桌面安装包或浏览器插件；无数据库、无对外 HTTP API |
| 数据通道 | 只读调用 Sorftime MCP（主力）与 `sorftime-cli`（补充）；原始返回追加留痕，调用记账写入台账 | **不执行任何电商后台写操作**（不上架、不改 Listing、不调广告竞价、不下单、不绕登录/反爬） |
| 报告产物 | Markdown、JSON、工作台内嵌 6 页签交互报告与可下载的**单文件交互式 `report.html`** | 无在线多人协作后台、无实时监控推送大屏 |
| 成本与算账 | 确定性程序算账、预算守卫、余额预检、跨轮复用、断点续跑 | **不承诺盈利**，也不保证每轮一定能选出合格品；花掉的积分照扣 |
| 平台差异 | 按平台/站点真实接口能力开关功能（如仅 US 有广告转化率与 USITC 税表） | **不是**所有平台同口径算毛利；接口没给的维度写 `缺 / 待核`，不补 0 冒充 |
| 自动化节奏 | `daily.mjs`、`heartbeat.mjs` 为单次 CLI 命令 | **不是**常驻守护进程；如需定时跑，需用户自配系统计划任务或 cron |
| AI 辅助分工 | 可选本地模型（Ollama / `llama-server`）、云端 OpenAI 兼容 API 或直连宿主 Harness / Code AI 做机械分类、排序、视觉初核与对话编排 | AI **不算账、不改硬门槛**；无 AI 时机械辅助层如实跳过或降级，不假装做过 |
| 合规与法律 | 关键词专利初筛、外观以图搜专利、强相关在权发明读权利要求、USPTO 商标初查、生成 FTO triage 底稿 | **不是法律意见，不保证没有漏检**；采购/开模前仍须按需做正式 FTO 或咨询律师 |

---

## 二、本地可视化指挥舱（`npm run ui`，0 积分开箱可体验）

克隆仓库后运行 `npm ci && npm run ui`，**不配任何密钥、不花 1 积分**即可浏览真实界面：内置经脱敏的 **11 款美国站 A/B/C 级官方实测样本**（`3 A / 2 B / 6 C`，其中 9 款含完整实测净利与回本数据、2 款缺广告费如实标注「待核（缺广告费）」、1 款含 `FTO RED` 高警示示例）以及 **7 份实测商业报告**（见 `selection-engine/web/verified-picks-seed.json`）。用户自己跑出的新品会自动合并置顶。

> 注：为避免签名 URL 过期与密钥风险，内置种子样本剥离了第三方临时专利缩略图链接，专利画布默认展示纸质「官方专利证件卡」与一键跳转 `Google Patents ↗`；用户配好密钥跑完自己的本地新批次后，新检索到的专利线稿图会直接并排展示。

| 板块 | 包含能力（全部已在本地指挥舱接线） |
| --- | --- |
| **指挥台** | 顶部 AI 对话入口 + **2×2 可交互联动分析图**（收益分布与象限 / 高潜力单品排行 / 专利与风控水位 / 首批资金与回本概览）+ 精选商品数据表（带主图、毛利条、专利状态徽章与 `Amazon ↗` 直达链接） |
| **AI 选品工作流** | 统一收拢 **AI 总控对话**（5 位专属智能体：总控编排 / 全平台选品 / 核价寻源 / 专利排雷 / 原声诊断，支持 OpenAI Tool-Calling ReAct 循环、持久化记忆与结果回流）+ **亚马逊蓝海**（US/GB/DE）+ **全平台选品**（5 平台 / 33 站点 / 38 预设）+ **单品核价排雷**（链接智能解析 + 1688 寻源）；启动付费任务前强制弹中文积分预估确认窗 |
| **选品库 · 精选商品** | 严格只收 **A / B / C 级**可做商品（排除 D 级与淘汰品），画廊/表格切换；点击任意商品滑出**全高 3 页签核验抽屉**：① **商品与货源**（主图 / 1688 参考报价 / `Amazon 详情页 ↗`）② **专利附图与 FTO**（50/50 对比画布 + AI 视觉判级 A/B/C + 命中清单 + 非法律意见声明）③ **回款周期预测**（DD+7 双周结算 J-Curve + 5 节点时间轴 + 4 滑块实时重算；缺广告费诚实显示待核态并可切假设模拟） |
| **选品库 · 选品报告** | 展示出货批次（默认隐藏 0 款排查灰卡、界面无系统心跳噪声）；内置 **6 页签分栏商业报告**（`利润与资金 \| 回款周期 \| 市场趋势 \| 流量与广告 \| 专利与货源 \| 原始附录` + `展开全部 / 分栏查看`）并支持一键下载交互式离线 HTML |
| **选品库 · 实盘追踪** | 记分牌框架，用于后续手工登记打样/上架/真实到岸价与月净利，沉淀自己的实盘 ROI |
| **设置与连接** | **对话式 AI 配置助手**（无需提前配大模型即可工作，0 积分）：<br>· **Sorftime MCP / CLI**：直链官方一键配置页（[open.sorftime.com/mcp?apk=1](https://open.sorftime.com/mcp?apk=1) / [open.sorftime.com/api](https://open.sorftime.com/api) 及国际站），支持整段复制粘贴、拒绝带星号掩码文本、前后端双重脱敏、`0600` 本地存储、0 积分测连通查余额与服务端一键同步 CLI<br>· **本地 AI**：只读探测 CPU / 内存 / NVIDIA 显存或 Apple Silicon 统一内存 / Ollama 状态，分 4 档推荐模型（`qwen2.5:14b` / `7b` / `3b` / `qwen2.5vl:7b` 等），白名单内一键 `ollama pull` 并自动持久化到 `~/.sorftime/local.json`<br>· **云端 AI & Harness 直连**：5 个厂商预设（DeepSeek / 通义千问 / 智谱 GLM / Kimi / OpenAI）粘贴 API Key 即配，或一键启用「直连 Harness / Code AI（0 额外 API Key）」并复制宿主协作指令；右侧保留可折叠高级手动表单 |

---

## 三、平台与数据源真实能力矩阵

> 只有 **Amazon US / GB / DE** 具备隐赚榜接口，能跑 `blueocean` 主线；其余站点和平台只能走通用选品 `select` 或对应取数/档案程序。

| 平台 / 站点 | 蓝海 `blueocean` | 通用选品 `select` | 环节剧本 `stage` | 单品深挖 `dive` | 市场体检 `market` | 日报看板 `brief` | 已知接口边界与限制 |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Amazon US** | ✅（隐赚榜主线） | ✅（25 预设） | ✅（1–13） | ✅ | ✅（含全球消费者偏好） | ✅ | 能力最全：有广告转化率、1688 报价、USITC HTS 关税、头程、佣金、2026 FBA、评论/变体、专利与 USPTO 商标 |
| **Amazon GB / DE** | ✅（隐赚榜） | ✅ | ✅ | ✅ | ✅ | ✅ | **无广告转化率**；**跳过 USPTO 商标**（提示改查 EUIPO / DPMA）；广告缺口计入等级继续披露；非美元站默认不出美元毛利（除非手工补齐成本行） |
| **Amazon 其余站点** | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | 无隐赚榜，不能跑 `blueocean`；无广告转化率与 US 税表 |
| **Walmart（US）** | ❌ | ✅（3 预设） | 部分适用 | ✅ | ✅ | ✅ | `brief` 商品只能按词搜样本，非类目榜单；缺广告转化率与完整利润口径 |
| **TikTok Shop** | ❌ | ✅（4 预设，含视频/达人） | 部分适用 | ✅（含 `--videos` / `--creators`） | ✅ | ✅（支持 `--backfill`） | 侧重商品与视频/达人带货信号；缺完整利润口径 |
| **Temu** | ❌ | ✅（4 预设） | 部分适用（含 14 号） | ✅（供货价账） | ✅ | ✅（`top10` 口径） | 全托管走**供货价账**（`--temu-supply-price`），不是零售价账；无卖家 Listing 与广告竞价环节 |
| **Shopee（默认 SG）** | ❌ | ✅（2 预设） | 部分适用 | ✅ | ✅ | ✅ | 缺广告转化与完整利润口径，需手工补成本行 |
| **Mercado Libre** | ❌ | ❌ | ❌ | ❌ | 仅 `mercado` 视角 | ❌ | 仅提供 `mercado-keyword-scan` 关键词扫描数据面，暂无独立选品/深挖闭环 |

**辅助数据源（非独立电商站点）**：

- **1688**：按词搜货、以图搜货、比价与报价分级（`A/B/C/D`，用于成本核算）。
- **Reddit / Quora**：站外需求、痛点与场景讨论证据。
- **专利 / USPTO 商标 / USITC HTS**：关键词与外观以图专利初筛、美国注册商标检索（仅 US）、美国海关税号与 301 关税核实（仅 US）。

---

## 四、六大程序、14 环节、57 数据面与 38 预设全清单

### 1. 六个程序（统一入口 `run.mjs`）

| 程序 | 职责 | 典型入口 |
| --- | --- | --- |
| `blueocean` | 隐赚指数蓝海选品主线（仅 Amazon US/GB/DE），含卖家画像引擎与 4 档 `--mode`（`铺货 / 精铺 / 精品 / 品牌化`） | `run.mjs blueocean` |
| `select` | 通用选品：方向词 → 细分类目 → 拉榜 → 判品 → 深挖 → 记账（38 个预设） | `run.mjs 1 --preset=<预设>` |
| `stage` | 环节剧本：针对单个商品（或 10/12/13 环节的关键词）跑判据线，证据不足诚实判 `待核` | `run.mjs <环节号或key>` |
| `dive` | 单品深挖档案：成本 / 需求 / 同款 / 对手 / 专利 / 带货 / 备货 / 1688 货源检索 | `run.mjs dive --id=<编号>` |
| `market` | 市场体检：只取数、不下三档结论（17 个视角，含全球消费者偏好） | `run.mjs market <视角>` |
| `brief` | 日报看板：读快照出日报、利润看板、跨平台对比（默认不发请求） | `run.mjs brief` |

另有自然语言规划入口：`run.mjs ask "<原话>"`（等价 `route.mjs "<原话>"`），默认**只出计划、不花积分**，加 `--run` 才实际调用接口。

### 2. 十四个运营环节（`stage` / `select`）

| 编号 | key | 名称 | 必需输入 | 说明 |
| ---: | --- | --- | --- | --- |
| 1 | `selection` | 选品 | 方向词 | 挂 38 个打法预设；Amazon US/GB/DE 可走 `blueocean` |
| 2 | `listing` | Listing 全项诊断 | ASIN / 商品编号 | 检查能否上架、该改哪项、怎么验证 |
| 3 | `keywords` | 关键词布局诊断 | ASIN / 商品编号 | 词覆盖、核心词位置与补换词建议 |
| 4 | `ads` | 广告侦察与可承受 ACOS | ASIN / 商品编号 | 投广告划不划算、对手投放与止损线 |
| 5 | `reviews` | 评论与差评改款 | ASIN / 商品编号 | 差评痛点归纳与改款价值判断 |
| 6 | `pricing` | 定价与价格带体检 | ASIN / 商品编号 | 类目价格带位置与低价带压力 |
| 7 | `competition` | 竞争与卖家结构 | ASIN 或类目 | 集中度、卖家结构与新面孔空间 |
| 8 | `launch` | 新品上市节奏 | ASIN / 商品编号 | 上新时机、旺季前置与失败信号 |
| 9 | `replenish` | 备货与资金节奏 | ASIN / 商品编号 | 备货量、断货风险与资金占用 |
| 10 | `crossplatform` | 跨平台扩张 | ASIN / 类目 / 词 | 跨平台表现与扩张判断 |
| 11 | `brand` | 品牌与店铺布局 | 类目或卖家 | 品牌化必要性与对手店铺结构 |
| 12 | `compliance` | 合规与认证 | 产品词或图 | 专利 / 认证 / 禁售风险初筛（仅给词未查专利时诚实判 `待核`） |
| 13 | `social` | 站外需求与舆情 | 词 | Reddit / Quora 真实需求与买家原话 |
| 14 | `temuPricing` | Temu 上架前体检 | Temu 商品 id | Temu 供货价口径与上架前必核项 |

> 数据面与环节严格区分：某个环节缺少关键数据时（如纯关键词未做专利查询），直接输出 `待核`，不会伪造通过。

### 3. 五十七个数据面、十七个 `market` 视角与三十八个预设

- **57 个数据面**（定义在 [workflows.json](workflows.json)，完整清单见 [docs/工作流总表.md](docs/工作流总表.md) 或运行 `run.mjs --list`）：只取数、不给三档结论；覆盖 **17 个 `market` 视角**：
  `preference`（全球消费者偏好）、`category`、`structure`、`voice`、`discover`、`keywords`、`favorites`、`trend`、`keyword`、`creator`、`seller`、`social`、`compliance`、`history`、`tree`、`mercado`、`monitoring`。
- **38 个选品预设**按平台分布：`Amazon` **25 个**、`TikTok Shop` **4 个**、`Temu` **4 个**、`Walmart` **3 个**、`Shopee` **2 个**。
- **95 条老编号别名**：保留历史编号到预设或数据面的映射（以 `workflows.json` 为准）。
- **1 条内置环节链**：`asin-triage`（一条 ASIN 的三连诊断）。
- **1 个配套技能**：[skills/amazon-ip-review](skills/amazon-ip-review)（专利与 IP 人工复核规范与模板）。

### 4. 配套运维与后处理脚本

| 脚本 | 作用 | 是否默认花积分 |
| --- | --- | :---: |
| `selection-engine/programs/setup.mjs` | 环境自检、秘钥配置路径说明、本地/云端 AI 指引 | 0 积分 |
| `selection-engine/programs/ui.mjs` | 本地可视化指挥舱（`npm run ui`，仅 `127.0.0.1`）：对话式配密钥与本地模型、多智能体编排、启动与实时日志、交互报告、记分牌录入 | 启动 0 积分 |
| `selection-engine/programs/daily.mjs` | 日常初筛轮次（加 `--dry` 只预估；拒绝重型算账参数 `--deep`） | `--dry` 为 0 积分 |
| `selection-engine/programs/heartbeat.mjs` | 每日心跳：知识库保质期、快照新鲜度、记分牌到期提醒、出日报、本地备份 | 默认 0 积分（`--collect` 才采快照） |
| `selection-engine/programs/html-report.mjs` | 给已有蓝海/选品结果目录补生成单文件 `report.html` | 0 积分 |
| `selection-engine/programs/harness-bridge.mjs` | 无本地模型时，列出/查看待答云端任务、离线合并 AI 看图复核结果 | 0 积分 |
| `selection-engine/audit/consolidate-picks.mjs` | 合并多轮选品结果并去重 | 0 积分 |
| `selection-engine/audit/leads-pipeline.mjs` | 对初筛线索单独推进深挖算账（`--dive=N`） | 视参数 |
| `selection-engine/audit/track-picks.mjs` | 观察名单基线登记（`--baseline`）、真实卖货结果登记（`--outcome`）与后续涨跌复查（`--check`） | `--baseline` / `--outcome` / `--report` 为 0 积分 |

---

## 五、蓝海选品主线与判定口径

```mermaid
flowchart LR
  A["卖家画像 / 方向词"] --> B["隐赚榜发现 (US/GB/DE)"]
  B --> C["类目结构预筛 + 闸门"]
  C --> D["品级硬门 + 经济预检"]
  D --> E["1688 核价 + 关税头程 + 广告账"]
  E --> F["关键词专利 / 外观图搜 / 商标 / 权利要求复核"]
  F --> G["A / B / C 候选或淘汰品"]
  G --> H["report.html + blueocean.md + FTO triage 底稿"]
```

- **候选等级（只有 A / B / C + 淘汰品）**：只统计未解决真缺口与警示结论合计——**A=0、B=1、C=2**；合计 ≥3 项或命中红牌（如外观在权视觉判 A 高度相似）不再给字母等级，直接标为**淘汰品**（转 `rejected`，不进最终候选、不生成 FTO）。旧落盘 D 级仅兼容读取。
- **1688 报价等级（独立口径 `A/B/C/D`）与规格对齐**：B 级只是相似品挂牌参考价，未验证同款/库存；中位数前会做件数/材质核验，分离整套价与单件价（避免重复乘件数），拦截多件装 `<¥1` 单颗引流价与 `>15` 倍异常价差。下单前仍须按报告末尾人工核价线索复核实价。
- **积分与中断保护**：
  - 蓝海开跑前免费查账户余额；未显式传 `--credit-budget` 时按 `余额 − 留 500` 封顶，不足 `500` 不跑；`--max` 默认 `4000`。
  - 跨轮复用 `--reuse-days=7`（0=关闭）：窗口内规则指纹一致的隐赚榜、商品详情、已深查结论自动复用（0 积分重核）；待核项不复用。
  - 中途因预算停下时保留进度，支持 `--resume-run=<目录>` 断点续跑。
- **历史实测参考**：见 [docs/案例-蓝海选品实测.md](docs/案例-蓝海选品实测.md)（真实跑出的候选、耗时、积分消耗及全部边界，不美化、不隐瞒 0 候选轮次）。

---

## 六、快速上手

### 方式 A：可视化指挥舱（推荐非技术卖家，2 分钟配好）

1. 安装 Node.js（版本见 `.nvmrc`，当前 `25.8.1`），在仓库根目录执行：

   ```bash
   npm ci && npm run ui
   ```

2. 浏览器打开 `http://127.0.0.1:3848/`（0 积分，直接看 11 款官方实测样本与 7 份报告）。
3. 点击左侧「设置」，用**对话式 AI 配置助手**完成连接：
   - 打开 [Sorftime MCP 配置页](https://open.sorftime.com/mcp?apk=1)（国际站：[open-intl.sorftime.com/mcp](https://open-intl.sorftime.com/mcp)）或 [CLI 配置页](https://open.sorftime.com/api)，点「让AI帮你配 / 复制配置指令」整段粘贴发给助手，自动脱敏写入本机 `0600` 文件并跑 0 积分连通测试；
   - 按需点「检测电脑推荐本地 AI」一键配置 Ollama 模型，或选云端 API 厂商粘贴 Key，或一键直连当前电脑的 Harness / Code AI（0 额外 API Key）。

### 方式 B：命令行常用命令

```bash
# 先看目录与预估（0 积分）
node selection-engine/programs/setup.mjs            # 环境自检与配置指引
node selection-engine/programs/run.mjs --menu       # 14 个环节菜单
node selection-engine/programs/run.mjs --list       # 全部工作流（14 + 57 + 38）
node selection-engine/programs/daily.mjs --dry      # 看日常初筛预估
node selection-engine/programs/heartbeat.mjs --dry  # 看每日心跳检查项
node selection-engine/programs/blueocean.mjs --help # 蓝海主线全部参数
node selection-engine/programs/route.mjs "帮我选品"  # 自然语言出计划（不加 --run 不花积分）

# 实跑示例（花积分前先看预估；占位参数必须换成真实值）
node selection-engine/programs/run.mjs blueocean --site=US --credit-budget=3500 --max=400
node selection-engine/programs/daily.mjs --platform=walmart
node selection-engine/programs/run.mjs 2 --id=<ASIN>
node selection-engine/programs/run.mjs dive --id=<ASIN> --keyword="<主词>" --budget=500
node selection-engine/programs/run.mjs global-preference --term="<产品词>" --definition="<定义>"
node selection-engine/programs/heartbeat.mjs --collect
node selection-engine/programs/html-report.mjs <运行目录>
```

**凭证存放位置**（仅本机读取发请求，绝不打印或写入日志）：

- Sorftime MCP：`~/.sorftime/mcp.json`、`~/.codex/config.toml`、`SORFTIME_MCP_AUTH` 或 WorkBuddy 直连 MCP（见 [docs/WorkBuddy使用指南.md](docs/WorkBuddy使用指南.md)）。
- Sorftime CLI：`~/.sorftime/config.json`。
- 本地 AI：`~/.sorftime/local.json`（环境变量 `SORFTIME_LOCAL_URL` / `SORFTIME_LOCAL_MODEL` 优先）。
- 云端 AI / Harness 模式：`~/.sorftime/ai.json`（环境变量 `SORFTIME_AI_BASE_URL` / `SORFTIME_AI_KEY` / `SORFTIME_AI_MODEL` 优先）。

---

## 七、数据落盘位置

| 内容 | 路径 | 说明 |
| --- | --- | --- |
| 运行报告 | `out/<程序>/<日期>/` | Markdown / JSON / `report.html` / `fto-triage/` |
| 原始接口返回留痕 | `demo_raw/`、`demo_raw.jsonl` | 数字溯源证据，不进 git |
| 调用与本地模型台账 | `out/audit/call-ledger.jsonl`、`out/audit/local-ledger.jsonl` | 记录每次调用与实报 token |
| 缓存 | `out/cache/`、`out/local-cache/` | 跨轮复用与降本缓存 |
| 快照与备份 | `series/`、`out/backup/snapshots/` | 日报历史快照与本地备份 |

详见 [docs/数据保留与归档.md](docs/数据保留与归档.md)。

---

## 八、离线检查与 CI

```bash
npm test                 # 全量离线测试（使用临时目录和假 MCP 端点，0 积分）
npm run lint             # ESLint
npm run format:check     # Prettier 格式检查
npm run typecheck        # 核心模块 TypeScript JSDoc 类型检查
npm run secrets:history  # gitleaks 全仓与历史密钥扫描（需本机装 gitleaks）
```

GitHub Actions（`.github/workflows/ci.yml`）会在推送到 `master` 及 PR 时自动跑以上检查与密钥扫描。

---

## 九、文档地图

| 我想做什么 | 去看 |
| --- | --- |
| 第一次装好用起来 | [docs/新用户先读.md](docs/新用户先读.md) |
| 查 14 环节 + 57 数据面 + 38 预设 | [docs/工作流总表.md](docs/工作流总表.md) |
| 了解 6 个程序详细用法 | [docs/四个程序.md](docs/四个程序.md) |
| 蓝海选品主线与铁律 | [docs/蓝海选品.md](docs/蓝海选品.md) / [docs/选品铁律-详细.md](docs/选品铁律-详细.md) |
| 判据阈值与程序约束 | [docs/程序约束-详细.md](docs/程序约束-详细.md) / [docs/选品判据-中小卖家.md](docs/选品判据-中小卖家.md) |
| 跨国消费者偏好分析 | [docs/全球消费者偏好分析.md](docs/全球消费者偏好分析.md) |
| 卖家原话编译成 `ask.json` | [docs/ask-schema.md](docs/ask-schema.md) |
| 查 Sorftime 接口与参数 | [docs/接口速查.md](docs/接口速查.md) |
| 配本地模型 / 云端 API / 视觉复核 | [docs/本地模型与云端补做.md](docs/本地模型与云端补做.md) / [docs/视觉复核接入.md](docs/视觉复核接入.md) |
| 在 WorkBuddy 里使用 | [docs/WorkBuddy使用指南.md](docs/WorkBuddy使用指南.md) |
| 看真实跑过的案例与局限 | [docs/案例-蓝海选品实测.md](docs/案例-蓝海选品实测.md) |
| 架构、开发约定与安全规则 | [AGENTS.md](AGENTS.md) / [ARCHITECTURE.md](ARCHITECTURE.md) / [CONTRIBUTING.md](CONTRIBUTING.md) / [SECURITY.md](SECURITY.md) |
| 变更历史 | [CHANGELOG.md](CHANGELOG.md) |

---

## 十、边界声明与许可

- 所有报告只是基于当次接口返回的数据整理与初筛参考，**不构成盈利承诺、投资建议或法律意见**；选什么、做不做由使用者自己判断。
- 专利 / FTO 输出只是检索底稿，**不保证没有漏检**；采购、开模前请按需做正式 FTO 或咨询专业律师。
- 报告中的 `缺 / 待核 / 估算 / 未检出` 请按原样理解，“接口没数据”不等于“市场不存在”或“没有风险”。
- 许可：**MIT**，详见 [LICENSE](LICENSE)。
