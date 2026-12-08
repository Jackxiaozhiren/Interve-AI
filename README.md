# Interve AI

**An open-source, zero-subscription platform for multimodal practice simulation and Agentic evaluation — with the browser as the execution engine.**

Interve AI started as a mock-interview trainer. It is now a **declarative scenario-pack engine**: the same browser sandbox, whiteboard, voice loop, Agentic Copilot traps and evidence rubric run four different fields of practice — tech and data, quant and finance, business strategy, and academic research defence — from JSON content, not from new code.

Every score carries the verbatim quote it came from, a confidence level, and a drill for the next attempt. Nothing is scored from a face, a voice tone or a personality guess.

> **Use boundary.** Practice and evaluation only. Never a hiring screen, an elimination tool, or an automated judgement about a person. No protected-attribute inference, no employment decisions.

---

## What makes it different

| | |
|---|---|
| **The engine is domain-agnostic** | A scenario pack is metadata plus cases. Adding a field of practice is a JSON PR, not a fork. |
| **Code runs in the browser, for real** | DuckDB-Wasm executes the candidate's SQL and Pyodide executes their Python inside a Web Worker. No server round-trip, no code leaves the tab. |
| **The AI is the thing being tested** | Agentic mode hands the candidate a copilot that is confidently wrong. You are scored on whether you caught it, not on whether you can out-recall it. |
| **The rubric is evidence-bound** | A dimension cannot be scored without a quote from this transcript, and abstention is a legal outcome. |
| **Zero subscription, genuinely** | `docker compose -f docker-compose.opensource.yml up` with a local Ollama. No Supabase, no Stripe, no seat count. |
| **The benchmark is public** | The trap taxonomy, the exact prompts and a deterministic scorer are in the repo. Scores only appear after a real run. |

## Four scenario packs, one engine

61 cases. Each is a real decision with sample data, a hidden failure mode, a staff-level rewrite and a Copilot trap.

| Pack | Domain | Cases | What it drills | Tools on |
|---|---|---|---|---|
| **Tech & Data** | `tech-data` | 52 | Metric moves, A/B design, causal confounds, ranking and LLM systems, SWE design, grad-level research defence | SQL · Python · Whiteboard · Voice · Agentic |
| **Quant & Finance** | `quant-finance` | 3 | Expected shortfall when the hedge is the only liquid leg, alpha that lives in an untradeable overnight gap, an IFRS 9 provision frozen on a stale calibration | Python · SQL · Whiteboard · Voice · Agentic |
| **Business & Consulting** | `business-strategy` | 3 | A price increase modelled on survey intent, a blended CAC hiding a dying channel, a take rate raised on a leaking GMV base | SQL · Python · Whiteboard · Voice · Agentic |
| **Academic & Research Defence** | `research-defense` | 3 | An ablation inside seed variance, a state-of-the-art claim selected over 41 leaderboard submissions, a p-value that survives neither power nor multiplicity | Python · Whiteboard · Voice · Agentic |

The original 52 keep their four calibrated scoring lanes (`ds-strategy`, `ml-ai-systems`, `quant-stats`, `swe-grad`) and their thirteen-per-lane structure, so historical sessions and reports never resolve to a different standard. The three new packs score against their own calibrated rubrics in `content/rubrics/` — a business case is not graded on quant risk dimensions.

Browse them at `/cases` (filter by pack, lane, difficulty, company style) or open one in the free sandbox at `/demo`.

## The engine

**Browser execution.** `src/lib/sandbox/` runs SQL on DuckDB-Wasm and Python on Pyodide, each in its own Web Worker, fetched on the first *Run*. The engines are static workers under `public/workers/`, never part of a page chunk, so `/`, `/cases` and every non-coding page ship exactly the bytes they shipped before the sandbox existed. A run is hard-bounded: the worker is terminated and rebuilt rather than asked politely to stop. No Wasm, no CDN, offline CI — the caller gets `unavailable` and falls back to the structured validator, so a closed network never costs a candidate the ability to answer.

The measurable claim is architectural, not a benchmark: **execution happens in the tab, so latency is engine-in-process rather than a network round-trip**, and the enforced ceiling is the runner's timeout. Reproduce it yourself — open `/demo`, press Run, and watch the network panel stay empty.

**Agentic Copilot.** The in-room assistant is a deterministic simulator: the same question always yields the same complete-looking, subtly wrong artifact — a netted risk number, a `COUNT(*)` over events, a `label_ts`-derived feature, a 74-epoch baseline compared to a 120-epoch model. Every prompt, insert, run, edit and verification note lands in `copilot_audit_log` and is scored by the `ai_collaboration_and_audit` dimension, which exists only in this mode. No tokens are spent and no transcript leaves the machine.

**Evidence rubric.** `DimensionSchema` requires at least one quote per scored dimension, a confidence level, and names the follow-up that would settle a low-confidence call. Thin transcripts produce `abstention_flag: "insufficient_evidence"` instead of an invented number.

## Agentic Trap Benchmark (`/benchmarks`)

The traps the product uses to train people are also a public instrument for evaluating models. `/benchmarks` publishes:

- **The protocol** — model role, temperature, token cap, the exact prompt template, and the scoring rules.
- **The taxonomy** — 14 categories across four packs, from Simpson pooling and event-grain errors to liquidity mismatch, denominator substitution, confounded ablations and underpowered claims.
- **The results table** — `trap_catch_rate`, `blind_copy_rate`, `staff_correction_rate`, with the sample count that produced them.

**Nothing is published until it is measured.** A fresh clone renders `PENDING` for every model, because a placeholder score is the exact failure the benchmark exists to detect. `content/validate` refuses a results file whose `status` is not `measured`.

```bash
npm run eval:agentic-traps:dry     # zero network calls: validates the instrument
npm run eval:agentic-traps -- --models=deepseek-chat \
  --base-url=https://api.deepseek.com/v1 --api-key=$KEY
npm run eval:agentic-traps -- --models=llama3.1 \
  --base-url=http://localhost:11434/v1          # local, zero cost
```

The dry run is not a smoke test: it proves the copilot's own claim classifies as a blind copy (otherwise the instrument would be blind to the failure it measures) and that no catch signal matches the claim. A real run writes `content/benchmarks/results/agentic-traps-<date>.json`, which is the only thing that can fill the table.

## Zero-subscription self-hosting

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
docker compose -f docker-compose.opensource.yml up --build
# → http://localhost:3000
```

That single command starts the whole product against a local Ollama on `llama3.1`. No Supabase, no Stripe, no account. All 61 scenarios, the browser sandbox, the whiteboard, voice and Agentic mode are available.

Want Ollama in the same compose project?

```bash
docker compose -f docker-compose.opensource.yml --profile ollama up --build
docker compose -f docker-compose.opensource.yml exec ollama ollama pull llama3.1
# then set OPENAI_BASE_URL=http://ollama:11434/v1
```

Any OpenAI-compatible endpoint works — DeepSeek, vLLM, LiteLLM, OpenRouter, OpenAI itself:

```bash
AI_BACKEND=openai-compatible
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
OPENAI_API_KEY=sk-...
```

`AI_BACKEND` is the explicit switch. Leave it unset and the historical Zhipu default is preserved exactly; the self-host lane changes nothing until you ask for it. `/pricing` in open-source mode prints the backend, the model and the host it is actually talking to, so a misconfigured deployment is visible instead of silently calling a vendor you have no key for.

## How it compares

Structural differences, not marketing. No vendor is named because their terms change and this table should not rot.

| Dimension | Typical hosted simulation platform | Interve AI (self-hosted) |
|---|---|---|
| Cost model | Per seat, per interview or per credit | None. You pay your model provider, or nothing with a local model |
| Where the code runs | Vendor servers | The candidate's browser, in a Web Worker |
| Where transcripts go | Vendor database | Your machine; Supabase optional |
| Model choice | Whatever the vendor routes to | Any OpenAI-compatible endpoint, including a local one |
| Adding a new field | A feature request | A JSON scenario pack plus `npm run content:validate` |
| Scoring transparency | A composite score | Per-dimension anchors, verbatim quotes, confidence, abstention |
| Benchmark claims | Vendor-reported | Public protocol, deterministic scorer, `PENDING` until measured |
| Exit cost | Export, if offered | It is your clone |

What this table does **not** claim: that a self-hosted local model matches a frontier model on every case. It does not, and `/benchmarks` exists to measure exactly that instead of asserting it.

## Contribute a scenario in three minutes

```bash
npm run pack:create -- --slug=my-case --domain=quant-finance
# fill every FILL_ME marker
npm run content:validate && npm run eval:agentic-traps:dry
```

The scaffolder writes a schema-shaped case, registers it in the typed import registry, and refuses to let a half-finished skeleton pass: every placeholder carries the sentinel `FILL_ME`, and `content:validate` rejects a case that still contains it. `.github/workflows/validate-case-pr.yml` runs the same two gates on any PR that touches `content/`, the case bank or the pack registry, plus a check that every new case file is actually reachable from `src/lib/case-bank.ts`.

A good case has: a decision someone actually owns, 8–15 rows of sample data at a stated grain, one named flaw a senior reviewer catches in seconds, an Agentic Copilot artifact that is plausible and wrong, and a rubric anchor for each level. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Quickstart without Docker

```bash
git clone https://github.com/Jackxiaozhiren/Interve-AI.git
cd Interve-AI
npm ci
cp .env.example .env.local     # fill ZHIPU_API_KEY, or set AI_BACKEND=openai-compatible
npm run verify                 # content + secrets + facts + lint + typecheck + tests + build (keyless)
npm run dev                    # http://localhost:3000
```

Generate a session secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Public routes: `/cases`, `/cases/[slug]`, `/benchmarks`, `/demo`. `/` and `/landing` sit behind the private-pilot home gate — set `ALLOW_PUBLIC_HOME=1` to render them anonymously.

## Environment

| Var | Required | Notes |
|---|---|---|
| `ZHIPU_API_KEY` | AI features (free tier) | Server-only. Free allowance covers daily practice and the eval smoke |
| `OPENAI_BASE_URL` | Zhipu compat | Default `https://open.bigmodel.cn/api/paas/v4/`; shared with the self-host lane |
| `AI_BACKEND` | Optional | Empty keeps Zhipu. `openai-compatible` routes every default-resolved call to `OPENAI_BASE_URL` + `OPENAI_MODEL` |
| `OPENAI_MODEL` / `OPENAI_COMPAT_MODEL` | Self-host | Model id for the compatible lane, e.g. `llama3.1`, `deepseek-chat` |
| `OPENAI_COMPAT_API_KEY` | Self-host | Gateway key; use `local` for an Ollama that ignores it |
| `SESSION_SECRET` | Production | ≥16 chars, 64-hex recommended; production fails closed without it |
| `NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY` | Optional | Without them the app keeps sessions locally; with a free project apply `001`+`002` then `npm run verify:supabase-free` |
| `APP_MODE` | Optional | `opensource` (default) or `cloud` (entitlements + Stripe skeleton) |
| `BYOK_PROVIDER` + its key | BYOK only | `openai` / `anthropic` / `ollama`, each with its own key variable |
| `STRIPE_*` | Cloud only | Checkout returns 503 until configured; nothing charges by default |

Full annotated list: [`.env.example`](.env.example) and [`.env.opensource.example`](.env.opensource.example).

## Architecture

```
content/packs/*.json  →  scenario packs (domain, tools, rubric, launch case)
content/cases/*.json  →  cases + tables + code challenge + copilot trap
content/rubrics/*.json → calibrated 1–5 anchors per dimension
content/benchmarks/    → trap suite (protocol, taxonomy, items) + measured runs

/cases → /demo or /interview?caseId=… → room (voice + Monaco + tldraw + Agentic panel)
       → evaluation (rubric + evidence) → dashboard / report / replay / drills
```

Deeper reading: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/audit/ARCHITECTURE_CURRENT.md`](docs/audit/ARCHITECTURE_CURRENT.md), [`docs/audit/REPOSITORY_TRUTH.md`](docs/audit/REPOSITORY_TRUTH.md).

## Testing

| Lane | Command |
|---|---|
| All keyless | `npm run verify` (content → secrets → facts → lint → typecheck → unit+integration → build) |
| Content and packs | `npm run content:validate` (61 cases / 7 rubrics / 4 packs / 17 published traps, plus the trap suite) |
| Benchmark instrument | `npm run eval:agentic-traps:dry` (zero calls) |
| E2E | `npm run test:e2e:smoke`, `npm run test:a11y` (Chromium: `npm run e2e:install-browser`) |
| Rubric calibration | `npm run rubric:calibrate:dry` (zero calls), `npm run rubric:calibrate` (live) |

CI (`.github/workflows/ci.yml`, all free): `npm run facts:check` → `npm run lint` → `npm run typecheck` → `npm run test` → `npm run falsify` (every guard must be able to go red) → `npm run build` → `npm run test:eval` → Playwright chromium smoke → `npm run audit:deps`, which holds the shipped tree at zero criticals and pins every developer-tree critical in `docs/audit/deps-critical.json` by name. A secret-gated job runs the free live eval and skips on forks. A Docker/Vercel consistency step fails the build if `output: standalone`, the Node major or the `.env*` ignore rule drift. PR red blocks merge.

On a laptop the full 13-project matrix — four browsers across three widths plus a phone geometry project — is local-only, not a CI lane: the runner installs Chromium alone.

## Security and responsible AI

- Every AI route: session, Zod I/O, byte caps, per-IP limits, `x-request-id`, PII-free logs.
- Uploads: 5 MB / 60k-char caps, SVG refusal, MIME and size double-checked.
- No face, voice-tone, accent or protected-attribute inference. Banned by tests, not by policy prose.
- `npm run secrets:scan` and `npm run audit:deps` gate the tree; a developer-tree critical must match `docs/audit/deps-critical.json` exactly.
- Model and output limitations: [`docs/ai-governance/LIMITATIONS.md`](docs/ai-governance/LIMITATIONS.md).

## AI and prompts

Central registry `src/ai/providers/registry.ts` (ONE construction site/vendor, ONE model table, ONE retry policy; `AI_MOCK=1` handler tests). Versioned prompts `src/ai/prompts/` (17 registered prompts, each carrying its own version; the folder's 4 other `.ts` files — `index.ts`, the registry itself, `strict-json.ts` and `label-fence.ts`, plus `agentic.ts` with the AI-assisted scoring rules — are helpers, not prompts). Model ids: `glm-4-flash` (default), `glm-4.7-flash` (thinking, `thinking:{type:enabled}` + 65k cap server-side), `glm-4v-plus/flash` (diagrams/docs, `data:image/*` only), `gemini-2.5-flash/1.5-pro/1.5-flash`, `gpt-4o/mini` (optional). OpenRouter free third lane (opt-in only, never default): `?model=openrouter` → `nvidia/nemotron-3-ultra-550b-a55b:free` (free-form chat, text-only, no structured output), `?model=openrouter-structured` → `deepseek/deepseek-v4-flash-0731:free` (structured-output candidate). Needs server-only `OPENROUTER_API_KEY`; free models rotate + rate-limit, so Zhipu/Gemini stay primary. `generateObject` (10 routes, R3-frozen) still works in AI SDK v7 — `system:`→`instructions:` migrated 11/11; new code uses `generateText`+`Output.object`; per-route migration keyed MVVP, and 12 files still call the deprecated object APIs — that count is the ratchet `debt.deprecatedObjectGenFiles` in `docs/audit/facts.limits.json`, so it may only go down. Untrusted resume/JD/answers are fenced as data (17 prompt files carry the `UNTRUSTED` markers plus ignore-instruction hardening).

Self-host deployments can move every default-resolved call off Zhipu without touching a route: `AI_BACKEND=openai-compatible` plus `OPENAI_BASE_URL` / `OPENAI_MODEL`. The registry resolves it in one place (`resolveDefaultChatModel`), including the primary→fallback path, so a self-hoster never falls back to a vendor they have no key for.

## Data model

7 tables (`interviews, evaluations, practice_sessions, telemetry, achievements, orama_index, assessments`). History frozen: `0001` (UUID/JSONB) vs `001` (BIGSERIAL/TEXT[] + open `USING(true)` policies). Current: `002_session_ownership.sql` (additive: nullable `user_id` + owner indexes + `TO authenticated auth.uid()=user_id` + contained `TO anon user_id IS NULL`; rollback header inside) and `010_user_entitlements.sql` (cloud mode only: one row per user, credit counter, `consume_hosted_credit` RPC; no client write policy — the Stripe webhook writes with the service-role key). Never delete history — only add migrations. Free live check: `npm run verify:supabase-free` (anon-key, read-only, skips keyless with exit 0); cross-user denial stays pinned by static contract `tests/integration/rls-policies.test.ts` until two free-tier users exist to exercise it.

## Deploy

Vercel (`vercel.json`: `npm ci`) or Docker (`Dockerfile`: `node:24-alpine`, `npm ci`, `output:standalone`). Set `ZHIPU_API_KEY` + `SESSION_SECRET` + (optional) Supabase vars in the host env. Release gate: engineering all-green, zero fake AI, every score has evidence+uncertainty, injection/fairness/stability pass, RLS/auth/rate-limit pass, Lighthouse 达标或有解释 (the dated scores live in `docs/audit/archive/LIGHTHOUSE_V10.md`, which is their only home), docs let a newcomer run clean-room.

The one-command self-host path is `docker compose -f docker-compose.opensource.yml up --build`; the image ships `content/` beside the standalone server so a results file or a new scenario pack can be dropped in without a rebuild.

## Numbers in this README

Every figure above is a count you can reproduce with a command, or an architectural property you can observe. There is no growth metric, no user count, no satisfaction rate and no latency claim that has not been measured here. That is deliberate: this repository treats a stale or invented claim as a defect, and several guards (`content:validate`, `facts:check`, `tests/unit/user-facing-numbers.test.ts`) exist to keep it that way.

## License

Licensed under the [Apache License 2.0](LICENSE). Copyright © 2026 Zhiren Xiao.
