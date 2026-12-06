# Interve AI

**Practice the interview you are actually going to have — and get a score you can argue with.**

Interve AI runs a goal-based mock interview (voice or text, code editor, whiteboard), then grades it against a fixed rubric where **every score carries the verbatim quote it came from, a confidence level, and a drill for the next attempt**. Nothing is scored from a face, a voice tone, or a personality guess.

> For job-seekers: explainable, verifiable training. **Practice only — never a hiring-screening / elimination tool.** No face→emotion/personality/hireability scoring, no protected-attribute inference, no employment decisions. Every score ships with evidence + uncertainty + a training-estimate disclaimer.

## Try it without a key

`/demo` is a public, keyless walkthrough: pick a track, answer one question, see how a debrief is shaped — evidence quotes, confidence, and the trap the answer fell into. No signup, no model call, no data stored.

Screenshots: run `npm run dev` and open `/demo` (public), `/setup` (wizard), `/interview?id=<id>` (live room), `/dashboard` + `/dashboard/report/[id]` + `/dashboard/replay/[id]` (analysis), `/practice` (drills), `/dashboard/privacy` (data rights). `/` and `/landing` are behind the private-pilot home gate by design — set `ALLOW_PUBLIC_HOME=1` to render them anonymously; `/demo` needs no flag.

## The four tracks

The setup wizard asks for one of four tracks, not a list of eleven modes. Each track pins the rubric, the tools, and the kind of follow-up you get.

| Track | What it drills | Tools on |
|---|---|---|
| **Data Science & Product Analytics / Strategy** (`ds-strategy`) | Metric moves, A/B design, correlation-vs-causal traps, SQL/Python follow-ups | Code |
| **Machine Learning & AI Systems** (`ml-ai-systems`) | ML coding, LLM/agent system design, offline-vs-online evaluation trade-offs | Code + whiteboard |
| **Quant & Statistical Modeling** (`quant-stats`) | Probability intuition, hypothesis testing, risk measures, portfolio constraints | Code + whiteboard |
| **US Tech SWE & Grad School Admission Mock** (`swe-grad`) | Algorithm coding, system design, bilingual debriefs | Code + whiteboard |

The engine underneath still knows the finer interview types (recruiter screen, behavioral, technical, coding, system design, data/ML, product case, business case, salary negotiation, leadership, custom). A track is the default path through them, and the plan can still mix types when the JD or resume calls for it.

## Why the score is arguable

Three properties separate this from a "rate my answer" wrapper, and each one is enforced by a schema rather than by prompt wording:

1. **Evidence or it did not happen.** A dimension cannot be scored without at least one quote from *this* transcript (`DimensionSchema.evidence`). The report renders the quotes under the score, not in a footnote.
2. **Confidence is part of the score.** Each dimension states `high | medium | low`, and a low-confidence dimension must name the follow-up that would settle it.
3. **Abstention is legal.** When the transcript is too short or contains no quotable action, the evaluator sets `abstentionFlag: "insufficient_evidence"` and the report says so instead of inventing a number.

The rubric side is a calibrated, versioned bank under `content/rubrics/` (1–5 anchors per dimension, with the behaviour each level looks like), and the case side is a benchmark bank under `content/cases/` — one worked case per track per failure mode, each with the follow-up that exposes it. `npm run content:validate` checks both against their JSON Schemas in CI, so a contributor cannot add a rubric with a missing anchor.

## Open core: two modes, one codebase

| | `APP_MODE=opensource` (default) | `APP_MODE=cloud` |
|---|---|---|
| Paywall | none | plan + credit ledger |
| Model keys | your own (`BYOK_PROVIDER`, or local) | hosted, metered by the credit ledger |
| Case bank | all benchmark cases | all benchmark cases (no content gating) |
| Billing routes | return `mode: "opensource"`, no spend | Stripe Checkout + webhook |

Self-hosting is the default: clone, add a key, run. `APP_MODE=cloud` turns on `user_entitlements` (migration `010`), the quota intercept in the evaluation route, `/pricing`, and the Stripe Checkout/webhook skeleton. The billing code is a working skeleton, not a live store — it needs your Stripe price IDs and webhook secret before it can charge anyone, and `/pricing` says so on the page. Setup steps: [`docs/DEPLOYMENT_SAAS.md`](docs/DEPLOYMENT_SAAS.md).

## Start here: implementation and evidence

- [Developer setup](docs/DEVELOPMENT.md) · [Architecture](docs/ARCHITECTURE.md) · [Testing](docs/TESTING.md)
- [AI evaluation](docs/AI_EVALUATION.md) · [Model limitations](docs/ai-governance/LIMITATIONS.md) · [Privacy](docs/PRIVACY.md) · [Security reporting](SECURITY.md)
- [Pruning audit — what was removed in this pass, and why](docs/PRUNING_AUDIT_2026-11-30.md)
- **Use boundary:** This project is for interview practice and feedback, **not** candidate screening, hiring decisions, or automated personality inference.
- **Reuse boundary:** No repository-level open-source license is currently included. Public source access alone does not grant permission to redistribute or relicense the code; seek the maintainers' permission before reuse.

## What it is

Goal-based interview training loop: **Setup (target company/role/JD/resume/level/round/language/difficulty → Interview Plan) → GreenRoom preflight → Live interview (voice/text + Monaco coding + tldraw whiteboard, optional camera self-view) → Evidence-grounded evaluation (rubric V2 + readiness, not hire/no-hire) → Diagnose → Drill → Retry → Compare → Track (Dashboard trends / Replay turns / Privacy center).**

## Architecture

```
Setup → interviews (Supabase) → Interview room (useChat stream + Whisper/Kokoro workers + Monaco + tldraw snapshot)
  → interview-chat (planner→interviewer→analyzer→state→follow-up) → analyze-interview (rubric registry + EvaluationV2Schema)
  → Dashboard/Report/Replay/Drills/Progress ── Privacy Center / ai-governance / evals
```

- See `docs/audit/REPOSITORY_TRUTH.md` (HEAD + H1-H11 evidence), `docs/audit/ARCHITECTURE_CURRENT.md`, `docs/audit/MASTER_AUDIT.md`, phase reports (`STABILIZATION/TRUTHFULNESS/EVALUATION_V2/AI_ARCHITECTURE/INTERVIEW_ENGINE/PRODUCT_LOOP/AUDIO/UX/EVAL/SECURITY/PERF_REPORT.md`), `docs/research/TECH_RESEARCH.md`, `docs/ai-governance/{MODEL_CARD,EVALUATION_CARD,DATA_POLICY,RISK_REGISTER,LIMITATIONS}.md`.

## Features

- Four tracks above, each mapping to the engine's interview types and tools; Easy→Expert adaptive difficulty; 10/15/20/30-min budgets; bilingual debrief switch (中文 / English) on the setup step.
- Resume×JD gap matrix (unknowns stay unknown, gaps-first focus), STAR/behavioral/technical/system-design rubrics (1-5 anchors + verbatim evidence + confidence + improvement drills).
- One drill per rubric dimension + weakest-first plan + per-question Retry→Compare + attempts deltas.
- Replay turn-level (Q/A/transcript/delivery/readiness/retry links); coding review (correctness/complexity/reasoning/tests/quality/expression); diagram review (missing parts/bottlenecks/SPOF/scale/reliability/security/observability/data-flow).
- Observable-only audio analytics (WPM/filler/interruptions/answer-sec/round-trip/STT confidence — never anxiety/personality/honesty); barge-in (user speech stops TTS); device picker + permission recovery; live captions + keyboard-first recording; Calm/LiveCaptions/Dyslexia modes.
- Privacy Center: collect/store/purpose/retention/delete/export; resumes encrypted in transit, transcripts user-controlled, raw audio/video never stored by default, frames local-only.

## Stack

`Next 16.3.5 / React 19.3.0 / TS strict / AI SDK v7 (ai@7.0.111, @ai-sdk/* 4.x) / Zhipu GLM (OpenAI-compat) + Gemini + optional OpenAI + Anthropic (BYOK) / Supabase Postgres / zustand + Context + Orama / MediaRecorder + SpeechRecognition + Whisper (transformers.js) + Kokoro-82M (kokoro-js) + energy VAD / Monaco / tldraw / recharts`. Node 24.x (`engines`, Docker `node:24-alpine`, CI `node-version: 24`).

## Quickstart (clean room)

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
npm ci
cp .env.example .env.local   # fill ZHIPU_API_KEY; generate SESSION_SECRET below
npm run verify               # content + facts + lint + typecheck + the vitest suite + build (keyless)
npm run dev                  # http://localhost:3000
```

Generate the session secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## Env

| Var | Required | Notes |
|---|---|---|
| `ZHIPU_API_KEY` | AI features (FREE tier) | Free registration at open.bigmodel.cn; server-only, never `NEXT_PUBLIC_*`. Free allowance covers daily practice + eval smoke |
| `OPENAI_BASE_URL` | Zhipu compat | Default `https://open.bigmodel.cn/api/paas/v4/` (OpenAI-compat wiring, intentional) |
| `OPENAI_API_KEY` | NOT needed (leave blank) | Only for explicit `?model=openai`; the free stack never calls it |
| `SESSION_SECRET` | Prod auth (FREE, local) | ≥16 chars (64-hex recommended); prod fails closed without it; dev loud fallback |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional persistence (FREE tier) | Without them the app runs on local fallback (`local-<uuid>` sessions); with a free project, apply 001+002 then `npm run verify:supabase-free` |
| `APP_MODE` | Optional | `opensource` (default: no paywall, BYOK) or `cloud` (entitlements + Stripe routes) |
| `BYOK_PROVIDER` + the key it selects | BYOK only | `openai` → `OPENAI_API_KEY`; `anthropic` → `ANTHROPIC_API_KEY` (+ optional `ANTHROPIC_MODEL`); `ollama` → `OLLAMA_BASE_URL` / `OLLAMA_MODEL`. All server-only |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` | Cloud only | Checkout returns 503 until these exist; nothing charges by default |

## AI

Central registry `src/ai/providers/registry.ts` (ONE construction site/vendor, ONE model table, ONE retry policy; `AI_MOCK=1` handler tests). Versioned prompts `src/ai/prompts/` (17 registered prompts, each carrying its own version; the folder's 4 other `.ts` files — `index.ts`, the registry itself, `strict-json.ts` and `label-fence.ts`, plus `agentic.ts` with the AI-assisted scoring rules — are helpers, not prompts). Model ids: `glm-4-flash` (default), `glm-4.7-flash` (thinking, `thinking:{type:enabled}` + 65k cap server-side), `glm-4v-plus/flash` (diagrams/docs, `data:image/*` only), `gemini-2.5-flash/1.5-pro/1.5-flash`, `gpt-4o/mini` (optional). OpenRouter free third lane (opt-in only, never default): `?model=openrouter` → `nvidia/nemotron-3-ultra-550b-a55b:free` (free-form chat, text-only, no structured output), `?model=openrouter-structured` → `deepseek/deepseek-v4-flash-0731:free` (structured-output candidate). Needs server-only `OPENROUTER_API_KEY`; free models rotate + rate-limit, so Zhipu/Gemini stay primary. `generateObject` (10 routes, R3-frozen) still works in AI SDK v7 — `system:`→`instructions:` migrated 11/11; new code uses `generateText`+`Output.object`; per-route migration keyed MVVP, and 12 files still call the deprecated object APIs — that count is the ratchet `debt.deprecatedObjectGenFiles` in `docs/audit/facts.limits.json`, so it may only go down. Untrusted resume/JD/answers are fenced as data (17 prompt files carry the `UNTRUSTED` markers plus ignore-instruction hardening).

### 2026.2 upgrades

- **Browser execution sandbox** (`src/lib/sandbox/`, `public/workers/`): the demo's 真实执行 button and the interview scratchpad run the candidate's SQL on DuckDB-Wasm and their Python on Pyodide, each inside a Web Worker. Engines are fetched from jsDelivr on the first Run and are never part of a page chunk (`grep` for engine symbols in `.next/static` returns nothing, and the 52 SEO pages load no sandbox chunk). A run is hard-bounded at 5 s — the worker is terminated and rebuilt — and a browser without Wasm, or an offline CI, falls back to the original structured validator instead of failing.
- **Agentic (AI-assisted) interview mode** (`src/lib/agentic/`): pick it in `/setup`, or link straight to `/interview?...&interviewMode=agentic`. The in-room Copilot is a deterministic simulator backed by 15 curated trap cases (Simpson pooling, label leakage, window anchoring, FDR, optional stopping, …), so the same question always yields the same flawed-but-plausible artifact — no tokens spent, no transcript sent anywhere. Every prompt, insert, run, edit and verification note is recorded in `copilot_audit_log` and scored by the `ai_collaboration_and_audit` dimension (added to the rubric only in this mode). Cases without a curated trap run in process-only form and say so.
- **Distributed rate limiting** (`src/lib/rate-limit-store.ts`): set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to count against one shared Redis; unset, the in-memory store is exact for a single instance. A Redis failure degrades to the local counter rather than 500ing.
- **Rubric calibration** (`scripts/eval-rubric-calibration.ts`, `evals/rubric-calibration.eval.test.ts`): `npm run rubric:calibrate:dry` validates the 12-sample bank, the rubric binding, the verbatim-evidence rule and the statistics with zero API calls; `npm run rubric:calibrate` runs the real evaluator twice per sample and writes Spearman ρ, per-track monotonicity, ICC(1,1) and the evidence hit rate to `docs/RUBRIC_CALIBRATION.md`. Without a usable key the live lane skips and writes nothing — see that document for the current measured status.

## Supabase / migrations

7 tables (`interviews, evaluations, practice_sessions, telemetry, achievements, orama_index, assessments`). History frozen: `0001` (UUID/JSONB) vs `001` (BIGSERIAL/TEXT[] + open `USING(true)` policies). Current: `002_session_ownership.sql` (additive: nullable `user_id` + owner indexes + `TO authenticated auth.uid()=user_id` + contained `TO anon user_id IS NULL`; rollback header inside) and `010_user_entitlements.sql` (cloud mode only: one row per user, credit counter, `consume_hosted_credit` RPC; no client write policy — the Stripe webhook writes with the service-role key). Never delete history — only add migrations. Free live check: `npm run verify:supabase-free` (anon-key, read-only, skips keyless with exit 0); cross-user denial stays pinned by static contract `tests/integration/rls-policies.test.ts` until two free-tier users exist to exercise it.

## Testing

| Lane | Command |
|---|---|
| All keyless ($0) | `npm run verify` (content → facts → lint 0 errors → typecheck → unit+integration → build; counts come from the run, they are not restated here) |
| Unit / integration | `npm run test:unit`, `npm run test:integration` |
| Content bank | `npm run content:validate` (8 cases / 4 rubrics / 4 tracks against their JSON Schemas) |
| AI eval keyless | `npm run test:eval` (all suites self-skip, exit 0 — harness + datasets still validated) |
| AI eval free live (≤3 flash calls) | `npm run test:eval:free` (needs free `ZHIPU_API_KEY`; golden weak-case + smallest injection vector; CI runs it only when the secret exists) |
| AI eval full (31+3 calls, nightly) | `npm run test:eval` with free key (golden MAE/adjacent/ρ/κ provisional + stability + injection + fairness; 1-concurrency free quota, never per-PR) |
| Supabase free live | `npm run verify:supabase-free` (anon read-only; skips keyless) |
| E2E smoke / full / a11y | `npm run test:e2e:smoke`, `npm run test:e2e`, `npm run test:a11y` |
| E2E journey | `Landing→Signup→Setup→resume+JD→Preflight→answer→complete→analysis→Replay→Drill→delete` (Playwright `chrome-1280x720` in CI; the 13-project matrix is local-only — see `docs/TESTING.md`, the runner installs chromium alone) |

CI (`.github/workflows/ci.yml`, all free): install → lint → typecheck → unit+integration → falsify (every guard must be able to fail) → build → eval keyless → supabase-free (skips without secrets) → Playwright chromium smoke → `npm run audit:deps` (shipped tree: zero criticals, no exception path; developer tree: must match `docs/audit/deps-critical.json` exactly), plus a secret-gated `free-eval-smoke` job (≤3 calls, skips on forks). CodeQL SAST (`.github/workflows/codeql.yml`): push + PR + weekly. PR red blocks merge.

## Security & privacy / Responsible AI

- Every AI route: session-required (401) + Zod I/O (400) + byte caps 128KB-8MB (413) + per-IP limits + `Retry-After`/`RateLimit-*` (429) + client+server abort + explicit retries + `x-request-id` + PII-free JSON logs. Uploads: 5MB/60k-char caps, SVG refusal, MIME+size double-check. `src/proxy.ts` (named `export function proxy`, nodejs-only) guards app pages + headers (CSP tightening tracked).
- XSS: LLM markdown via safe rendering path (strict allowlist tracked); secrets: 0 hits scan; deps: `npm run audit:deps` gates the shipped tree at zero criticals and pins every developer-tree critical in `docs/audit/deps-critical.json`, so no advisory is called unreachable without a name attached.
- Responsible AI: readiness (`Needs Foundation/Developing/Interview Ready/Strongly Prepared`) + training-estimate disclaimer, never hire verdicts; role-relevant competency alignment only (JD-explicit items); banned list enforced by tests (`tests/integration/prohibitions.test.ts` + `truthfulness.test.ts`): no face/voice→emotion/personality/honesty/intelligence/hireability/culture-fit, no accent→competence, no protected attributes.
- Evals (`evals/` + `src/ai/evals/metrics.ts`): 12 synthetic goldens (6 tracks × strong/weak) + injection (4 vectors) + fairness (surface-token swaps, no protected profiling); bars provisional until free-key nightlies + multi-rater labels.

## Deploy

Vercel (`vercel.json`: `npm ci`) or Docker (`Dockerfile`: `node:24-alpine`, `npm ci`, `output:standalone`). Set `ZHIPU_API_KEY` + `SESSION_SECRET` + (optional) Supabase vars in the host env. Release gate: engineering all-green, zero fake AI, every score has evidence+uncertainty, injection/fairness/stability pass, RLS/auth/rate-limit pass, Lighthouse 达标或有解释 (the dated scores live in `docs/audit/archive/LIGHTHOUSE_V10.md`, which is their only home), docs let a newcomer run clean-room.

## Roadmap / Limitations

Next: Supabase Auth cutover + live RLS/IDOR; keyed nightly evals + human calibration; `generateObject`→`generateText+Output` migration; single-shared-mic-stream refactor; Judge0/Pyodide multi-lang execution; continuous whiteboard vision; strict CSP allowlist; Upstash multi-instance limits; full bilingual prompts (no fake language selector until backend honors it). Heavy local models (Whisper/Kokoro) need cached/offline strategy. Billing is a skeleton until live Stripe keys exist. See `MASTER_AUDIT.md` P1-P3 + each phase report's "Deferred" section — nothing hidden.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Short version: `npm run verify` must pass, never delete a test to go green, and every scoring change ships with evidence + uncertainty + eval impact.
