# Interve AI

**把你真正要面搏的那一场，先在这里面一遍。**

Interve AI 跑一场有目标的模拟面试（语音或文字、代码编辑器、白板），然后按固定标尺打分：**每个分数都挂着它来自的那句原话、一个置信度，以及下一次该怎么练**。分数不从脸、声线或性格里推断。

> 面向求职者：可解释、可复核的练习工具。**只做练习，不做招聘筛选或淘汰工具。** 不做人脸/声线→情绪、性格、诚实度、可录用性的评分，不做受保护属性推断，不产出雇佣决策。每个分数都附带证据、不确定性说明，以及"这是训练估计、不是录用判断"的声明。

## 不配密钥先看一遍

`/demo` 是公开的零密钥体验页：选一条赛道，答一题，看一份复盘长什么样——原话证据、置信度、以及这一答踩到的陷阱。不注册、不调模型、不存数据。

`npm run dev` 后可看：`/demo`（公开）、`/setup`（向导）、`/interview?id=<id>`（实战间）、`/dashboard` 与 `/dashboard/report/[id]`、`/dashboard/replay/[id]`（分析）、`/practice`（专项）。`/` 与 `/landing` 默认在私域试点的首页门后，匿名查看需设 `ALLOW_PUBLIC_HOME=1`；`/demo` 不需要。

## 四条赛道

设置向导问的是"哪条赛道"，不是十一选一的题型清单。每条赛道固定了标尺、可用工具，以及追问的方向。

| 赛道 | 练什么 | 打开的工具 |
|---|---|---|
| **数据科学与产品策略**（`ds-strategy`） | 指标异动、A/B 设计、相关与因果的陷阱、SQL/Python 追问 | 代码 |
| **机器学习与 AI 系统**（`ml-ai-systems`） | ML 编码、LLM/Agent 系统设计、离线与线上评估的取舍 | 代码 + 白板 |
| **量化与统计建模**（`quant-stats`） | 概率直觉、假设检验、风险度量、组合约束 | 代码 + 白板 |
| **北美 SWE 与美研申请模拟**（`swe-grad`） | 算法编码、系统设计、中英双语复盘 | 代码 + 白板 |

引擎内部仍然认得细分题型（HR 初筛、行为、技术知识、编程、系统设计、数据/ML、产品案例、商业案例、薪资谈判、领导力、自定义）。赛道是穿过这些题型的默认路径；当 JD 或简历需要混搭时，计划仍可混用。

## 为什么这个分数可以拿来争论

三点区别，且都由 Schema 强制，而不是靠提示词里的措辞：

1. **没有证据就不给分。** 一个维度至少要有本场对话中的一句原话（`DimensionSchema.evidence`）才能落分；报告把原话渲染在分数下面，而不是塞进脚注。
2. **置信度是分数的一部分。** 每个维度都要标 `high | medium | low`；低置信度必须写清"再问一句什么能定论"。
3. **允许弃答。** 对话太短或没有任何可引用的动作时，评估器置 `abstentionFlag: "insufficient_evidence"`，报告照实说"证据不足、未可靠打分"，而不是编一个数字。

标尺侧是 `content/rubrics/` 下带版本的可校准题库（每个维度 1–5 级锚点，写明每一级长什么样）；案例侧是 `content/cases/` 下的标杆案例库，每条赛道每种典型失误都有一个完整案例，附上能逼出问题的追问。`npm run content:validate` 在 CI 里用 JSON Schema 校验两边，缺锚点的标尺提交不进来。

## 开源核心：两种模式，同一套代码

| | `APP_MODE=opensource`（默认） | `APP_MODE=cloud` |
|---|---|---|
| 付费墙 | 无 | 套餐 + 额度账本 |
| 模型密钥 | 自带（`BYOK_PROVIDER` 或本地） | 平台托管，按额度计量 |
| 案例库 | 全部标杆案例 | 全部标杆案例（不做内容分级） |
| 计费路由 | 返回 `mode: "opensource"`，不产生费用 | Stripe Checkout + Webhook |

默认就是自托管：克隆、填一个密钥、跑起来。`APP_MODE=cloud` 才打开 `user_entitlements`（迁移 `010`）、评估路由里的额度拦截、`/pricing`，以及 Stripe Checkout/Webhook 骨架。计费代码是**可用的骨架，不是能收钱的商店**：没有你自己的 Stripe 价格 ID 和 Webhook 密钥之前它只会返回 503，`/pricing` 页面上也是这么写的。部署步骤见 [`docs/DEPLOYMENT_SAAS.md`](docs/DEPLOYMENT_SAAS.md)。

## 从这里读实现与证据

- [开发环境](docs/DEVELOPMENT.md) · [架构](docs/ARCHITECTURE.md) · [测试](docs/TESTING.md)
- [AI 评估](docs/AI_EVALUATION.md) · [模型局限](docs/ai-governance/LIMITATIONS.md) · [隐私](docs/PRIVACY.md) · [安全问题上报](SECURITY.md)
- [本轮瘦身审计：删了什么、为什么](docs/PRUNING_AUDIT_2026-11-30.md)
- **使用边界：** 本项目用于面试练习与反馈，**不用于**候选人筛选、雇佣决策或自动化性格推断。
- **复用边界：** 仓库目前未附开源许可证。源码公开不等于授权分发或转授权；复用前请联系维护者。

## 它是什么

有目标的面试训练闭环：**设置（目标公司/岗位/JD/简历/级别/轮次/语言/难度 → 面试计划）→ 候场预检 → 实战（语音/文字 + Monaco 编码 + tldraw 白板，可选摄像头自视）→ 证据化评估（Rubric V2 + 就绪度，不产出录用/淘汰）→ 诊断 → 专项练习 → 重录 → 对比 → 追踪（看板趋势 / 逐轮回放 / 隐私中心）。**

完整英文说明（含每一项被测试钉住的数量断言）见 [`README.md`](README.md)。

## 快速开始（干净环境）

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
npm ci
cp .env.example .env.local   # 填 ZHIPU_API_KEY；SESSION_SECRET 用下面命令生成
npm run verify               # 内容校验 + 事实核对 + lint + 类型 + 测试 + 构建（零密钥）
npm run dev                  # http://localhost:3000
```

生成会话密钥：`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`。

## 环境变量

| 变量 | 是否必需 | 说明 |
|---|---|---|
| `ZHIPU_API_KEY` | AI 功能（免费额度） | open.bigmodel.cn 免费注册；仅服务端，绝不放进 `NEXT_PUBLIC_*` |
| `SESSION_SECRET` | 生产鉴权 | ≥16 字符；生产缺失即失败关闭，开发有显式降级提示 |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 可选持久化 | 不填则走本地回退会话；填了免费项目后先跑迁移再 `npm run verify:supabase-free` |
| `APP_MODE` | 可选 | `opensource`（默认）或 `cloud` |
| `BYOK_PROVIDER` 及其选中的密钥 | 仅 BYOK | `openai` → `OPENAI_API_KEY`；`anthropic` → `ANTHROPIC_API_KEY`（可选 `ANTHROPIC_MODEL`）；`ollama` → `OLLAMA_BASE_URL` / `OLLAMA_MODEL`。均仅服务端 |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` | 仅 cloud | 未配置前 Checkout 返回 503，默认不会产生任何扣费 |

## 测试

| 通道 | 命令 |
|---|---|
| 全量零密钥 | `npm run verify` |
| 单元 / 集成 | `npm run test:unit`、`npm run test:integration` |
| 内容库 | `npm run content:validate` |
| AI 评估（零密钥） | `npm run test:eval` |
| AI 评估（免费实调，≤3 次） | `npm run test:eval:free` |
| 端到端 | `npm run test:e2e:smoke`、`npm run test:e2e`、`npm run test:a11y` |

CI（`.github/workflows/ci.yml`，全部免费档）：安装 → lint → 类型 → 单元+集成 → 反证（每个守卫都必须能失败）→ 构建 → 零密钥评估 → Playwright 冒烟 → 依赖审计。红灯阻止合并。

## 安全与隐私 / 负责任 AI

- 每个 AI 路由：必须登录（401）+ Zod 输入输出（400）+ 字节上限（413）+ 按 IP 限流 + `RateLimit-*`（429）+ 双端中止 + 显式重试 + `x-request-id` + 无 PII 的 JSON 日志。
- 上传：5MB / 6 万字符上限，拒收 SVG，MIME 与尺寸双重校验。
- 负责任 AI：就绪度分级 + "训练估计"声明，永不产出录用结论；只做与岗位相关的胜任力对齐；禁用清单由测试强制（`tests/integration/prohibitions.test.ts` + `truthfulness.test.ts`）：不做人脸/声线→情绪、性格、诚实度、智力、可录用性、文化匹配，不做口音→能力，不涉及受保护属性。

## 贡献

见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。一句话版本：`npm run verify` 必须过；不许删测试换绿；任何评分改动都要带上证据、不确定性与评估影响。
