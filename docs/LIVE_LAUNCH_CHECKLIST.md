# Live 上线自查清单

按顺序勾选。**任何一项未勾选，不得切 Live。** 本清单对应 V2 的四条高杠杆改动：Demo 转化、多模态证据、Staff 复盘、成本护栏。

## 0. 代码与内容门禁（发布前 30 分钟）

- [ ] `npm run verify` 全绿：内容校验 → 密钥扫描 → facts ratchet → lint → typecheck → 1,673 项单测/集成 → 生产构建。
- [ ] `npm run test:e2e:mock` 与 `npm run test:e2e:smoke` 全绿，含 `/demo` 入口、Scorecard 导出与 `/share/[token]` 冒烟。
- [ ] `npm run secrets:scan` 输出 `secret scan OK`（当前基线：810 文件 / 5 模式 / 751 条历史提交）。
- [ ] 确认 `.env.local` 未进入 `git ls-files`；本地 test key / webhook secret 仅存在于本机。
- [ ] `/demo` 页面全程无 `fetch` 到 AI/语音/Supabase；白板不写 localStorage；分享链接为脱敏快照 token。

## 1. Stripe 密钥与价格

- [ ] 在 Stripe Dashboard **轮换**现有 `sk_test_` 密钥；旧 test key 作废，不在任何环境复用。
- [ ] 创建全新 Live 密钥 `sk_live_…` 与 Live Webhook signing secret `whsec_…`；**测试密钥不得残留**在 Live 环境变量中。
- [ ] 将 `STRIPE_PRICE_MONTHLY` 与 `STRIPE_PRICE_QUARTERLY` 替换为 **Live Price ID**（`price_…`），并在 Stripe 后台确认两项均为 `Active`、币种 `usd`、 recurring 周期正确。
- [ ] `APP_MODE=cloud`（或 `NEXT_PUBLIC_APP_MODE=cloud`）与 `BYOK_ALLOWED` 的最终取值已确认；切换后 `billing/checkout` 不再 404。
- [ ] `.env.example` 中的变量名与 Vercel 项目设置逐字一致；无拼写漂移。

## 2. Vercel 环境变量核对

逐项在 Vercel **Production** 环境确认（不是 Preview）：

- [ ] `STRIPE_SECRET_KEY` = Live secret key
- [ ] `STRIPE_WEBHOOK_SECRET` = Live webhook signing secret
- [ ] `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_QUARTERLY` = Live Price ID
- [ ] `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY`（仅服务端；确认未加 `NEXT_PUBLIC_` 前缀）
- [ ] `SESSION_SECRET`（生产随机值，非 `DEV_FALLBACK_SECRET`）
- [ ] LLM 密钥：`ZHIPU_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` / `OPENAI_API_KEY`（按实际启用的 provider）
- [ ] `USER_AI_BUDGET_RPD`（建议 200）与 `ALLOW_PUBLIC_HOME` / `ALLOW_PUBLIC_SIGNUP` 终值
- [ ] 确认 Preview 环境**没有** Live Stripe 密钥；Preview 继续用 test mode。

## 3. Webhook 与数据库

- [ ] Stripe Webhook 端点指向 `https://<生产域名>/api/billing/webhook`，事件至少包含：
  `checkout.session.completed`、`customer.subscription.created/updated/deleted`、`invoice.payment_succeeded/failed`。
- [ ] 用 Stripe CLI 向生产端点发一条测试事件，确认返回 2xx；检查 `billing_events` 表出现对应事件且只写一次（幂等）。
- [ ] Supabase 迁移 `001` → `003` → `006` → `010` → `011` 已按 `supabase/migrations/README.md` 顺序执行；`user_entitlements` 与 `billing_events` 的 RLS 已开启。
- [ ] 以两个不同 Supabase 用户抽查：`user_entitlements` 只能读到自己的行；service_role 写入正常。
- [ ] `/share/[token]` 与 `/s/[token]` 均为 `noindex`；随机 token 返回统一的失效页，不泄露报告是否存在。

## 4. 1 美元真实订单闭环（上线后立刻执行）

1. [ ] 用一张真实信用卡购买最低价套餐（如可用，先在 Stripe 设置 $1 test-price 的 Live 等价物；否则用最低 Live Price 完成一笔最小金额订单）。
2. [ ] Stripe Dashboard 确认 PaymentIntent `succeeded`、订阅状态 `active`、金额与 Price ID 匹配。
3. [ ] Webhook 日志确认 `checkout.session.completed` 已送达且返回 2xx；`billing_events` 无重复行。
4. [ ] 用付款账号登录生产站：`/api/billing/entitlements` 返回已授权；可创建一场完整面试。
5. [ ] 在 Stripe 后台**全额退款并取消订阅**，确认 `customer.subscription.deleted` 到达、权益撤销。
6. [ ] 记录订单 ID、时间、执行人到发布记录；不要在仓库或聊天中粘贴卡号/完整密钥。

## 5. 成本护栏与观察窗

- [ ] `guardRequest` 的 IP 限流、每日预算与新增的**单会话回合/Token 上限**均已生效：
  `interview-chat` 120 回合 / 120k tokens，`analyze-interview` 8 次 / 160k tokens；超限返回 429 与友好中文提示。
- [ ] 明确当前限流是**单实例内存实现**：若生产为多实例/多区域，先接入共享存储（Upstash/Redis）或限制单实例，否则实际上限会被实例数放大。
- [ ] Demo 页确认零模型调用：`/demo` 下任何按钮都不会产生 LLM 账单；Scorecard PNG 与分享链接均在浏览器本地生成。
- [ ] 上线后前 2 小时每 30 分钟查看一次 LLM provider 用量与 429 比例；异常流量立即降低 `USER_AI_BUDGET_RPD` 或暂停 `ALLOW_PUBLIC_SIGNUP`。

## 6. 回滚条件

- [ ] 任一密钥疑似泄露 → 立即在 Stripe / Supabase / LLM provider 轮换，并重新跑 `npm run secrets:scan`。
- [ ] 出现非预期模型账单或 Webhook 重复扣次 → 关闭注册入口、切换 `AI_MOCK=1` 作止血，再定位限流共享存储问题。
- [ ] Scorecard 分享链接出现任何个人信息 → 立即停用 `/share/[token]`，检查是否有人绕过 `sanitizeScorecard` 写入自定义字段。
