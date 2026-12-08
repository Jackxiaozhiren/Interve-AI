# Supabase Migrations — 执行顺序与冻结声明（P2-03）

> 铁律：migration 只增不改旧文件 + rollback 头；破坏性变更走 expand-contract；
> 大表 `CREATE INDEX CONCURRENTLY`。本目录无例外。

## 执行顺序（SQL Editor 逐个 Run）

1. `001_init_schema.sql` —— **正典初始 schema**（7 表：assessments / achievements / evaluations / interviews / orama_index / practice_sessions / telemetry；BIGSERIAL 主键 + defaults/CHECKs + 11 indexes + open policies）。`scripts/verify-supabase-free.mjs` 与 `004` 的 USAGE 行均以它为准。
2. `002_session_ownership.sql` —— owner 列 + owner/anon bridge 策略（additive，幂等）。
3. `003_per_operation_policies.sql` —— 按操作拆分（与 002 等谓词，零行为变化）。
   **注意：本项目的生产库从未呈现过这个形状。** 2026-10-12 读 `pg_policies` 得到的是
   每表 2 条：`Owner full access`（`cmd=ALL`）与 `Legacy anon unowned access`（`cmd=ALL`），
   不是四条逐操作策略。也就是说 003 的产物在这个项目里并不存在，任何按 003 的策略名去
   判断"桥已关闭"的检查都会看错对象——`006` 因此改为按谓词 drop（见其文件头）。
4. `004_practice_evidence.sql` —— practice 证据信封列（additive + nullable）。
5. `005_interview_session_columns.sql` —— interviews 的 6 个应用已在写的列
   （interview_type / custom_type_description / difficulty / time_budget_sec / plan / evaluation_v2）。
   **状态：已应用**（2026-10-12 `information_schema.columns` 实测 6 列全部存在，
   与 2026-10-02 的 `select=<col>&limit=1` 只读探测一致）。本文件此前写的"未在任何环境
   应用 / 生产库这 6 列实测缺失（42703）"是 2026-09 的点位观测，已被上述两次实测推翻。
   仍然成立的告诫：`Legacy anon unowned access` 未关闭之前，owner 为 NULL 的行任何持
   publishable key 者都可读写（详见第 6 条与 `docs/audit/anon-bridge-evidence.json`）。
6. `006_close_anon_bridge_content_tables.sql` —— 关闭留给 5 张内容表
   （interviews / evaluations / practice_sessions / assessments / orama_index）
   的 anon 桥；telemetry 与 achievements 的桥
   **保留**（前者按可观测性规范不含 PII 且仍被 owner-binding 测试钉住，后者写入
   尚未做 owner 强制，先关会把可用功能变成静默失败）。
   **状态：已在生产应用**——2026-10-16 经 Supabase MCP `apply_migration` 跑在 project
   `bfgglzjltfvfpobzscet`（`success: true`）；随后 `scripts/sql/verify-anon-bridge.sql`
   的关闭校验返回空集，`pg_policies` 全量导出里 5 张内容表只剩 `Owner full access`
   （`cmd=ALL`、`roles={authenticated}`），anon 桥只剩 telemetry 与 achievements 两条。
   本文件此前写的"已确认未应用"是 2026-10-12 的观测，在那之前一直成立：旧版按 003 的四个
   名字动手，而生产用的是另一个名字，所以它即便"执行成功"也关不掉任何东西；补上按谓词 drop
   + 残留计数 RAISE（见文件头步骤 2 与 3）之后才真正关掉。
   **部署状态以 `docs/audit/anon-bridge-evidence.json` 为准，不以本文件为准**
   （`tests/unit/migration-order.test.ts` 会把两边的说法对齐，不一致就红；条数与采集时间
   也只在那份 artifact 里，这里不复制一份没人看的数字）。
   顺序约束已满足，不再是前提：OAuth 是登录页的主路径
   （`src/components/auth/LoginForm.tsx`，演示表单已标"不保存数据"），而这 5 张表自 002
   cutover 起就拒绝无 owner 的写入（`src/lib/api-client.ts` 的 `OWNER_REQUIRED_TABLES`
   抛 `NO_OWNER`，调用方降级为 local-only）。也就是说演示账号从来没有过可读的历史，关闭
   桥不会让任何现存活人失去读写。
7. `007_report_disputes.sql` —— interviews 的 `report_disputes` JSONB 列
   （候选人异议：`{dimensionId, reason, note, createdAt}`，append-only，读取不改变任何分数）。
   **状态：已应用（2026-11-12）**——在 Supabase SQL Editor 对 project `bfgglzjltfvfpobzscet`
   执行 `ALTER TABLE interviews ADD COLUMN IF NOT EXISTS report_disputes …` 与列注释，
   返回 `Success. No rows returned`。执行前的状态是未应用，因此当时的写入方（PR #193）保持
   draft，未先合并再补列。
   顺序理由与 005 相同：`toSnakeCase` 会转发对象的每个 key，列不存在时整条 UPDATE 会以
   42703 失败，连带把保存面试记录的结算写入一起打掉，而症状指向网络而不是 schema。
8. `008_report_shares.sql` —— 报告分享链接的快照表 + `consume_report_share()` 消费函数。
   **状态：已应用（2026-11-13）**——在 project `bfgglzjltfvfpobzscet` 的 SQL Editor 整段执行
   （建表 + RLS + REVOKE + 两条策略 + 函数 + GRANT），返回 `Success. No rows returned`。
   执行前写入方（PR #195）保持 draft，未先合并再补表。
   匿名读取**只**经过该函数（`SECURITY DEFINER` + 固定 `search_path`，一次 `UPDATE … RETURNING`
   原子递增 `views` 并校验过期），表本身 `REVOKE ALL … FROM anon`，因此持有 publishable key
   的人无法枚举分享。库里只存 `sha256(token)`，不存可用链接。
9. `009_cohort_benchmarks.sql` —— 同类面试基准聚合函数 `cohort_benchmarks()`（issue #194 选项 A）。
   **状态：已应用（2026-11-14）**——在 project `bfgglzjltfvfpobzscet` 的 SQL Editor 整段执行，
   返回 `Success. No rows returned`。执行前写入方（PR #197）保持 draft。
   cohort = 同 `interview_type` + 同 `rubric_id` + 近 180 天；**门限 10 与窗口都硬编码在函数里**，
   不接受参数——参数化的 `min_cell` 会被传 1 绕过，"分布"退化成某个人的一行。只
   `GRANT EXECUTE … TO authenticated`，匿名调用者拿不到任何聚合。

10. `010_user_entitlements.sql` —— 云端订阅账本：`user_entitlements`（`plan_tier` /
    `credits_remaining` / `stripe_customer_id` / `status`）+ `consume_hosted_credit(uuid)`。
    **状态：当前 linked 项目（bfgglzjltfvfpobzscet）已于 2026-12-01 应用**；
    其他环境在 `APP_MODE=cloud` 部署前仍必须执行，否则评估接口按 fail-closed
    返回 `503 CONFIG_MISCONFIGURED`。只有 service_role 能写入；authenticated
    仅可读自己的一行，anon 没有任何策略。
11. `011_billing_lifecycle.sql` —— 真实订阅生命周期：`user_entitlements` 增加
    `stripe_subscription_id` / `current_period_end`；新增 service_role-only 的
    `billing_events` 与 `record_billing_event()`，让 Stripe 事件 first-write-wins，
    回放不能重置已消费额度；`consume_hosted_credit()` 增加 `status='active'` 门限，
    canceled / past_due 立即停止托管消费。
    **状态：当前 linked 项目（bfgglzjltfvfpobzscet）已于 2026-12-01 应用**；
    其他环境仍需紧接 010 执行；不新增任何 RLS 策略，anon 与 authenticated
    对 `billing_events` 都没有 grant。
12. `012_beta_feedback.sql` —— 盲测反馈表：1–5 评分 + 封闭卡点标签 + 最多
    300 字评论；`REVOKE ALL` 后只 `GRANT INSERT`，单一 `FOR INSERT` 策略允许
    anon / authenticated 写入，没有任何 SELECT 策略或 grant，因此普通用户
    无法读取他人反馈。`APP_MODE=opensource` 或 Supabase 未配置时，写入方
    （`src/app/api/feedback/route.ts`）优雅降级为本地日志，不依赖此表。
    **状态：当前 linked 项目（bfgglzjltfvfpobzscet）已于 2026-12-05 应用**
    （表、单一 insert 策略与 anon/authenticated grant 已在线核验）；其他环境在
    `APP_MODE=cloud` 部署前仍需执行。
13. `013_agentic_interview_audit.sql` —— 2026.2 AI 协作模式：`interviews` 增加
    `interview_mode`（`classic|agentic`，可空 + CHECK）与 `copilot_audit`（jsonb，
    助手交互审计：提问 / 回复 / 是否插入 / 是否运行 / 是否自行修改 / 验证笔记）。
    纯加列，不改任何策略：这两列落在 002 的 owner 策略覆盖内，候选人只能读写
    自己那一行；历史行保持 `null`，classic 会话不写。
    **状态：当前 linked 项目（bfgglzjltfvfpobzscet）已于 2026-12-08 应用**
    （SQL Editor 执行并通过 `information_schema.columns` 核验 `interview_mode`/`text`
    与 `copilot_audit`/`jsonb` 均已存在且可空）；其他环境首次部署前仍需执行。
    未写 `IF NOT EXISTS` 的约束名冲突风险为零（列名与 CHECK 都是新的）。

## 冻结文件（只读，永不执行、永不编辑）

- `0001_initial_schema.sql`（88 行）—— 历史遗留的另一份初始 schema，
  与 `001` 同 7 表但**类型不兼容**（UUID vs BIGSERIAL；无 RLS/indexes；非幂等）。
  `001` 的 `IF NOT EXISTS` 修不了类型：在跑过任一初始的库上跑另一个
  会得到混血 schema。前端按数字 id 假设（`src/lib/db.ts:22`，`Interview.id?: number`）。
  保留仅为历史取证（`rls-policies.test.ts` 断言其存在），**新库一律从 `001` 起**。

## 新迁移 checklist

- 文件名递增（`005_*.sql` 起），头注释写 Intent + Rollback（参考 `002/003` 头）。
- 只增不改：不动 `0001/001/002/003/004` 任何一行。
- 先跑 `tests/integration/rls-policies.test.ts`（谓词等价），再跑全 `npm run test`。
