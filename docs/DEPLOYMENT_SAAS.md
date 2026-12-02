# Cloud SaaS 部署（APP_MODE=cloud）

本文只描述云端托管模式。开源自托管请走根目录 [README.md](../README.md) 的 `APP_MODE=opensource` 路径——那是一条零付费墙、BYOK 的独立路线。

## 前置条件

- Node 24.x / npm ≥10；Vercel 或任意 Node 托管环境。
- 一个 Supabase 项目（Auth 开启），按 `001 → 002 → … → 010_user_entitlements.sql → 011_billing_lifecycle.sql` 顺序执行迁移。`0001` 是历史冻结文件，不要重放。
- 一个 Stripe 账号，创建两个**月付/季付 Recurring Price**，并记下 Price ID。

## 环境变量

复制 `.env.example` 为 `.env.local`（本地）或在托管平台设置同名变量。云端模式必须设置：

| 变量 | 用途 |
|---|---|
| `APP_MODE=cloud` 与 `NEXT_PUBLIC_APP_MODE=cloud` | 打开付费墙、额度计量与 Stripe 路由；两者必须一致 |
| `SESSION_SECRET` | 签名会话，≥16 字符 |
| `ZHIPU_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY` | 托管侧默认模型，服务端专用 |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 数据存储 |
| `SUPABASE_SERVICE_ROLE_KEY` | **仅服务端**：webhook 写 `user_entitlements`，配额函数执行 |
| `STRIPE_SECRET_KEY` | 创建 Checkout Session |
| `STRIPE_WEBHOOK_SECRET` | 校验 webhook 签名 |
| `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_QUARTERLY` | 月付 / 季付 Price ID（页面上的金额是占位示例，真实金额由这两个 ID 决定） |

BYOK 在云端默认关闭；如需打开，设置 `BYOK_ALLOWED=1` 并配置 `BYOK_PROVIDER` 与对应密钥。

## Stripe 配置

1. 在 Stripe Dashboard 创建产品与两个 Recurring Price（月付、季付）。
2. 把 Price ID 分别写入 `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_QUARTERLY`。前端显示的是占位金额，实际扣款金额由 Price ID 决定；未配置前 Checkout 返回 503。
3. 添加 Webhook 端点：`https://<你的域名>/api/billing/webhook`，订阅事件：
   `checkout.session.completed`、`customer.subscription.created`、`customer.subscription.updated`、
   `customer.subscription.deleted`、`invoice.payment_succeeded`、`invoice.payment_failed`。
4. 将端点的 signing secret 写入 `STRIPE_WEBHOOK_SECRET`。只有签名在 5 分钟窗口内有效的事件才会被处理。
5. Checkout 通过 `client_reference_id` 与 `subscription_data.metadata` 同时把用户 ID 写到 Session 和 Subscription 上；后续续费/失败/取消事件即使没有 Session 也能定位账本行。
6. 每个事件先写 `billing_events` 做 first-write-wins 幂等标记（`record_billing_event()`），再写 `user_entitlements`。重复投递不会重置已消费额度。
7. `invoice.payment_succeeded` 按 Price ID 对应套餐重置额度；`invoice.payment_failed` 标记 `past_due`；`customer.subscription.deleted` 标记 `canceled`。两类非活跃状态都会立即停止托管消费。

## 配额语义

- Free：`credits_remaining=1`，每次托管评估调用 `consume_hosted_credit(uuid)` 原子扣减；扣完返回 `402 PAYMENT_REQUIRED`。
- Pro：`plan_tier in ('pro_monthly','pro_quarterly')` 且 `status='active'` 时不做次数限制；`past_due` / `canceled` 即使 plan_tier 仍为 pro，也按 402 处理。
- 续费成功只重置额度；Webhook 重放不会二次充值。
- 开源模式：`consumeHostedCredit()` 直接返回 `unlimited`，不访问数据库，也不存在付费墙。
- 若云端配置缺失（Supabase service role 或迁移 010/011 未执行），评估接口返回 `503 CONFIG_MISCONFIGURED`，不静默放行。

## 验证清单

```bash
npm run content:validate
npm run verify
npm run test:e2e:mock
```

部署后手动检查：

1. 匿名访问 `/demo` 可完成脚本演示，无登录、无模型调用。
2. `/pricing` 在 `APP_MODE=opensource` 下不出现订阅按钮；在 cloud 下出现。
3. 登录后调用 `POST /api/billing/entitlements` 返回自己的 plan/credits。
4. Free 用户用完一次后，评估请求返回 `402`，并提示开源 BYOK 方案。
5. Stripe 测试模式完成一次 Checkout，webhook 日志为 `200`，`user_entitlements` 出现对应行。

### 本机真实 Stripe 测试模式链路

```bash
# 1. 先把 sk_test_... 写入 .env.local，然后创建测试 Price、Webhook Endpoint 与测试用户
node scripts/stripe-live-smoke.mjs setup

# 2. 用更新后的 .env.local 重启应用（webhook secret 在启动时读取）
npm run dev

# 3. 用真实 Stripe API 创建订阅，并把 Stripe 返回的真实事件签名回放到本地 webhook
node scripts/stripe-live-smoke.mjs subscribe

# 4. 读取账本，确认 plan_tier / credits_remaining / status / stripe_subscription_id
node scripts/stripe-live-smoke.mjs status
```

说明：Stripe 不能向 `localhost` 投递事件，因此第 3 步使用真实订阅产生的真实事件 JSON，并以 Stripe webhook endpoint 的 signing secret 重放到本地路由；事件内容没有被 mock 或手工伪造。生产环境应由 Stripe 直接投递到公开 HTTPS 端点。
