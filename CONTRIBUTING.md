# 贡献与改动规范

主规则见 [AGENTS.md](AGENTS.md)；两者冲突时以 AGENTS 的硬边界为准。

## 准备

- Node.js 版本取 `.nvmrc`；在仓库根执行 `npm ci`。
- 需要密钥扫描时安装 gitleaks（或用 `GITLEAKS_BIN` 指向可执行文件）。

## 改代码的顺序

1. 读 `AGENTS.md` 和相关文档；改选品规则前读 `docs/选品铁律-详细.md`，改程序前读 `docs/四个程序.md` 与 `docs/程序约束-详细.md`。
2. 先补能复现问题的离线测试，或至少同时补测试；测试用 `selection-engine/tests/_offline.mjs`，不发真实请求、不起真实 CLI。
3. 改完跑检查：先 `npm test`，再按 README「测试与检查」跑 lint / format:check / typecheck（全部离线、0 积分）。
4. 提交信息用 Conventional Commits，例如 `feat(backup): …`、`fix(select): …`、`docs: …`。一次提交只做一件事。

## 硬规则

- 自动取数走 `guardedCall` / `cliCall`，先 `startRun`；禁止生产代码裸调 `callTool` 或直接起 `sorftime` 进程。
- 新增命令行参数登记进 `programs/catalog.mjs`（测试会双向校验）。
- 修改映射记录字段时递增 `platforms/core/response-cache.mjs` 的 `CACHE_SCHEMA`。
- 会随数据变化的数字不要写死在代码或文档里；用程序现算或放进可复算产物。
- 核心基础设施文件保留 `// @ts-check`，不新增 `@ts-nocheck`。
- 状态格式变更要有迁移或兼容回退；删除旧字段要说明理由。
- 凭证、真实接口原始数据、`out/` 生成物不进 git；真实接口只用于经批准的、有调用上限的冒烟验证。
- 改本地模型提示词、换模型或动卖家判断相关逻辑后，补对应的离线单元测试；有本机模型时可另跑冒烟验证。
- 不再要求强制独立 Code Review 记录；但涉及资金、外部写入或凭证读取的改动，提交前自己写清风险、验证方法和回滚方式。

## 常用命令

```bash
npm test             # 全量离线测试
npm run lint         # ESLint
npm run format:check # Prettier
npm run typecheck    # 核心模块类型检查
npm run secrets:history  # gitleaks 扫整仓与历史
```

## 同步到开源版（`sorftime-workflow-oss`）检查清单

1. 排除目录：不复制 `series/`、`out/`、`demo_raw/`、`.workbuddy/`、`.workbuddy-ai/` 与 `.seller-profile.json`。
2. 保留开源版独有/差异文件：`LICENSE`、`docs/案例-蓝海选品实测.md`、`package.json`（`license: MIT`）、`package-lock.json`、`README.md`、`CHANGELOG.md`。
3. 核对 `.gitattributes` 已随仓同步（`* text=auto eol=lf`、`*.cmd`/`*.bat` 保持 CRLF），避免 Windows 默认检出造成读文件测试假失败。
4. 同步后在开源目录执行 `npm test && npm run lint && npm run format:check && npm run typecheck`，确认全绿且无私有路径/凭证/历史数据混入。
