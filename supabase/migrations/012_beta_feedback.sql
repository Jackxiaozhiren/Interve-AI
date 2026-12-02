-- ============================================================================
-- Migration 012: Beta 反馈收集表（V3 真人盲测）
-- VERSION: 12.0 | DATE: 2026-12-02 | STATUS: DRAFT — 尚未在任何环境应用
-- ============================================================================
-- Intent
--   只存三件事：1–5 分评分、一个封闭的卡点标签、最多 300 字的可选评论。
--   表名、字段、枚举与长度上限由 src/lib/feedback.ts 单一持有，本文件的
--   CHECK 约束是最后一道防线，不是第二套定义。
--
-- Why INSERT-only
--   反馈是盲测/早期用户的痛点沉淀，不需要被普通用户读回。REVOKE ALL 后再
--   只 GRANT INSERT，配合唯一的 FOR INSERT 策略：anon 与 authenticated 能写，
--   包括持 publishable key 的匿名调用者也无法 SELECT 他人的反馈。
--   没有 SELECT 策略、没有 SELECT grant，因此不存在"读自己那一条"的假象。
--
-- Rollback
--   DROP POLICY IF EXISTS "beta_feedback_insert" ON public.beta_feedback;
--   DROP TABLE IF EXISTS public.beta_feedback;
--   回滚会丢失全部反馈，执行前请先导出。
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.beta_feedback (
  id BIGSERIAL PRIMARY KEY,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  friction_tag TEXT NOT NULL CHECK (
    friction_tag IN ('语音延迟', '追问太浅', '题目不贴合', '评分不准', '体验很棒')
  ),
  comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.beta_feedback ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.beta_feedback FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.beta_feedback TO anon, authenticated;

CREATE POLICY "beta_feedback_insert" ON public.beta_feedback
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

COMMENT ON TABLE public.beta_feedback IS
  'Beta feedback: rating 1-5, closed friction tag, optional 300-char comment. Write-only; no read grant.';

-- VERIFICATION (after applying, in the Supabase SQL Editor)
--   SELECT count(*) FROM pg_policies WHERE tablename = 'beta_feedback';  -- expect 1
--   SELECT has_table_privilege('anon', 'public.beta_feedback', 'SELECT'); -- expect false
--   SELECT has_table_privilege('anon', 'public.beta_feedback', 'INSERT'); -- expect true
