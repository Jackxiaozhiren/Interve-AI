-- ============================================================
-- 2026.2 Agentic interview mode: the audit columns on interviews
-- VERSION: 13.0 | DATE: 2026-12-05 | STATUS: PENDING
-- Depends on: 002_session_ownership.sql (owner policies stay as they are)
-- ============================================================
-- Intent
--   The AI-assisted (Agentic) interview records two things the classic loop
--   never produced: which mode the session ran in, and the in-room Copilot
--   audit log (candidate prompt, bounded reply, and the observed actions —
--   inserted / ran / edited / verification note).
--
--   Both are additive and nullable: every existing row keeps `null` and renders
--   exactly as it did, and a classic session writes neither field. No RLS change
--   is needed — these are columns on a row the owner policies already cover, so
--   a candidate can only read and write their own audit log.
--
--   Why a column rather than localStorage only: the report is read from the row
--   by a signed-in session, and an audit log that exists only in the browser
--   would vanish the moment the candidate opens the report on another device —
--   the one place the record is supposed to be evidence.
--
-- Rollback
--   alter table public.interviews drop column if exists copilot_audit;
--   alter table public.interviews drop column if exists interview_mode;
--   (Dropping both columns is safe: no constraint, index or function reads them.)
-- ============================================================

alter table public.interviews
  add column if not exists interview_mode text
    check (interview_mode is null or interview_mode in ('classic', 'agentic'));

alter table public.interviews
  add column if not exists copilot_audit jsonb;

comment on column public.interviews.interview_mode is
  'classic | agentic — which interview loop the session ran (2026.2). Null on every pre-2.0 row.';

comment on column public.interviews.copilot_audit is
  'Agentic mode only: bounded array of {prompt, reply, insertedIntoEditor, ranAfterInsert, editedAfterInsert, note}. Server-side cap is 40 entries; see src/lib/agentic/audit-log.ts.';
