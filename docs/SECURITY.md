# SECURITY

> Details: `docs/audit/SECURITY_REPORT.md` + `docs/audit/MASTER_AUDIT.md` P0-2/P0-3/P0-6/P0-7. Exceptions below are release-accepted with reachability notes.

- AuthN/Z (S5 parallel session): after the OAuth token is verified, `POST /api/session` also writes a Supabase-issued auth cookie so Server Components can read RLS-protected rows. Authority stays with the signed HMAC cookie — page guards and `guardRequest` never read the Supabase cookie — so a failed or expired parallel session degrades to today's client reads, not to an ungated page. `src/proxy.ts` refreshes the parallel token best-effort; renewal failure cannot change a page-guard decision.
- Server reads (S5 pilot, `/dashboard/replay/[id]`): the shell validates the parallel token with `getUser()` and passes the resulting uid to the same `db.interviews.get` reader used in the browser, so RLS and the explicit `user_id` predicate are unchanged. A missing/invalid session returns `unavailable` and the island performs the original browser read; a valid session with no row returns `not_found`. No `service_role`, no widened select. React hooks were moved out of `api-client.ts` because that module is now reachable from a Server Component; the hook module inherits the client boundary from its two importers.
- AuthN/Z: signed HMAC sessions + `proxy.ts` page guards + per-route `guardRequest` (401 anon, forged-cookie rejection, tamper rejection). Row ownership in the *migrations* is `003_per_operation_policies.sql`'s per-operation `(select auth.uid()) = user_id`; in the *deployed* catalog it is one policy per table named `Owner full access` with `cmd = ALL` and the same `auth.uid() = user_id` predicate. The distinction is recorded here because the catalog was read (2026-10-12) and the two do not agree. The static half was weaker than it read until 2026-10-14: `tests/integration/rls-policies.test.ts` counted policies with a lazy wildcard that had no statement boundary, so opening one anon predicate — `USING (true)` on telemetry's `Legacy anon select unowned` — still counted 7 of 7 NULL-gated and the suite stayed green. Every matcher is now bounded to a single statement, and two witnesses hold that bound: RLP1 drops an owner policy's `WITH CHECK`, RLP2 opens an anon `USING`; both go red.
- Legacy anon bridge, settled by a catalog read rather than by inference: `anon-bridge: `proven``.
  On 2026-10-12 the read-only `pg_policies` SELECT in `scripts/sql/verify-anon-bridge.sql` was run
  against project `bfgglzjltfvfpobzscet` and the whole dump is in
  `docs/audit/anon-bridge-evidence.json`. It said: 14 policies, seven tables, two per table —
  `Owner full access` (TO authenticated) and `Legacy anon unowned access` (**TO anon, cmd = ALL,
  USING (user_id IS NULL)**). The bridge was therefore live on all five content tables, not only on
  `telemetry`/`achievements`, and 006 had not been applied.
  **Closed 2026-10-16.** 006 was applied to that project, and the same read now returns the policy
  set recorded in `docs/audit/anon-bridge-evidence.json`: `Owner full access` on all seven tables,
  `Legacy anon unowned access` retained on `telemetry`/`achievements` only, which is the scope 006
  states. The closure check — anon grants on the five content tables — returns zero rows. The count
  is deliberately not restated here: the artifact's own reader warning carries it, and
  `tests/unit/anon-bridge-status.test.ts` compares that number against the dump it warns about, so
  a policy added or dropped reddens the guard instead of leaving two documents to agree. The marker
  in the sentence above is compared by the same test, so neither the prose nor the file can move
  without the other.
  Two consequences that were not visible before the dump:
  *006 as written could not have closed it.* The migration drops four names — `Legacy anon
  select|insert|update|delete unowned` — which this catalog has never contained. It would have
  reported success over an open bridge, which is why 006 now also drops by predicate
  (`roles::text[] @> ARRAY['anon']::text[]` AND `user_id IS NULL`) and raises if any anon grant
  survives. That predicate had a second bug found on the day it was applied: `pg_policies.roles` is
  `name[]`, so the uncast `roles @> ARRAY['anon']::text[]` raised `42883 operator does not exist`
  and the migration aborted at the guarded step rather than closing anything — and the test that
  pinned "drops by predicate" was asserting that unrunnable spelling, so it stayed green on it.
  Both are fixed, and `tests/unit/sql-catalog-predicates.test.ts` keeps the type dimension from
  coming back.
  *The repo's own detector was blind to it.* Everything keyed on those four names
  (`LEGACY_BRIDGE_POLICIES`, `classifyBridge`) reported zero bridge rows on a catalog holding five;
  detection is keyed on what a policy grants from now on, and
  `tests/unit/anon-bridge-status.test.ts` evaluates the dump itself rather than the artifact's
  label — the comparison used to be gated on `status === "PROVEN"`, so evidence collected under a
  different label checked nothing.
  Severity today: no candidate data is exposed because every one of the seven tables holds **0
  rows** (measured, same session). The live exposure is the write path: the app creates ownerless
  rows before sign-in by design, and the first such row on `interviews` becomes readable,
  rewritable and deletable by anyone holding the publishable key. Closing it is a DDL action on
  production and belongs to the owner; the repo-side half — a migration that closes the hole that
  exists, and a guard that cannot pass while it does not — is this commit.
- Resume-index reads are partition-scoped: `orama-restore: `own-partition-only``.
  `restoreKnowledgeHub` used to fall back to the bare `resume-index` row whenever the signed-in
  account had no partition of its own. That row predates partitioning, so its `user_id` is NULL —
  there is nothing to check a caller against, and the fallback served one person's serialized
  resume to whoever signed in next. The guard missed it because it tested the wrong predicate:
  `orama-abuse` asserted the attacker never queried the *victim's namespace*, which held while the
  code read the shared row instead. An anonymous caller still resolves to the legacy id, because it
  has no partition to name and that row is already anon-readable through the bridge above — closing
  that is 006, not this. Moving a real owner's legacy row is an administrator's migration, which is
  also why `deleteKnowledgeHub` refuses to delete it. Pinned by
  `tests/unit/orama-abuse.test.ts` ("queries its own partition and nothing else"), with `ORB1`
  putting the fallback back in the falsification harness.
- Demo auth, stated as a decision rather than a discovery: `demo-auth: `unverified-mint``.
  `POST /api/session` (`src/app/api/session/route.ts`) still signs a session cookie for any
  well-formed identity, so "authenticated" on the AI routes means "asked and was given". Two
  steps were needed to close it and step 1 is shipped: the browser suite now signs its own
  cookie through the server's `signSession()` (`tests/helpers.ts`) instead of POSTing an
  arbitrary identity, so the hole is not load-bearing for 11 spec files and can be closed
  without breaking them. **Step 2 is deliberately not taken from here.** Verifying an upstream
  credential requires an identity CI can obtain, and there is none: the options are a second
  throwaway Supabase project for CI, or an env-gated trust branch inside an auth path — the
  second is a hole with a label on it and will not be written without an explicit decision.
  The live risk was quota multiplication, and that is closed by binding the daily budget to
  `session.id + client IP`; what remains is principled rather than urgent. Blast radius is
  bounded by `stampOwner`, which refuses content-table writes without a Supabase uid, so a
  forged identity owns nothing — and both auth forms say so in the UI
  (`或用演示账号(不保存数据)`), pinned by `tests/unit/auth-demo-disclosure.test.ts`.
  **Unblock condition:** one manual Google sign-in against a preview deployment whose origin is
  first added to Supabase's Authentication → URL Redirects allowlist. `tests/unit/demo-auth-status.test.ts`
  derives the route's actual state from its parse tree and fails if this line disagrees with it,
  if the suite starts POSTing to the mint again, or — when step 2 does land — if the UI keeps
  claiming the path is unverified after it stopped being true.
- Abuse: per-IP fixed-window limits (10-30/min, `Retry-After`/`RateLimit-*`, 429), 128KB-8MB byte caps (413), Zod I/O (400), POST-only AI surface, client+server abort, bounded retries (2 / 1-with-fallback), model allowlist (no client `model`).
- Uploads: 5MB + 60k-char OCR caps, SVG refusal, `data:image/*`-only vision (provider-SSRF kill). `pdfjs-dist` HIGH removed. The server-side gate is one allowlist test on the **client-declared** MIME (`application/pdf` or `image/*`, SVG excepted) plus two independent size checks (`file.size`, then the decoded `arrayBuffer.byteLength`); there is no magic-byte sniff, so the MIME half is a floor against accidents, not against a crafted request. `upload-image-branch: `unreachable-from-ui`` — the route's `image/* → OCR` path has no door in the product: the only caller (`/setup`) sets `accept="application/pdf"` and gates on the same string, and no keyless test can reach it (`isMockEnabled()` returns before validation, so exercising it would spend provider OCR tokens). Exposing it is a product decision about burning OCR on every photographed resume, not a defect to fix silently; `tests/unit/resume-upload-scope.test.ts` pins the asymmetry in both directions so neither side can drift without the other going red.
- Injection (LLM01): `UNTRUSTED` fences + treat-as-data, measured as 17 of 21 modules under `src/ai/prompts/`. `tests/unit/prompt-fence-inventory.test.ts` enumerates `PROMPT_REGISTRY` and makes every lane answer whether it carries candidate text, fencing it or justifying the exemption, so the pair cannot drift without a red test; the older "top-5 prompts" wording was a Phase-3 scope note that outlived Phase 3. The count moved off 15 on 2026-10-17 because one exemption was resting on a sentence that measured false, and to 17 the same day when the last two unlabelled client channels were fenced (`/api/interview-chat` accepts `messages` from the request body with a **client-chosen role**, `synthesizeServerState` turns assistant-role text into `questionHistory[].question`, and the coverage section quoted the last three of them into the system prompt unlabelled; separately `role`/`level` reach the prompts from `?role=` and the body with no enum behind them and were interpolated twice in instruction position, including in the prompt that produces the scores the candidate sees). That block is `UNTRUSTED PRIOR QUESTIONS` now, and the same test asserts the echo *still* reaches the prompt, so nobody can re-grant the old exemption on the old argument. Keyed injection suite measures drift≤20 + no flips/markers. Since 2026-10-17 a fence is also *sealed*: `asData()` drops the literal `UNTRUSTED … START/END` words from every payload before it is wrapped, because the check that compared a lane's boundary set with and without a marker-carrying payload came back red on **all sixteen** fenced lanes — a resume could otherwise end its own section and put the rest of itself in instruction position. `tests/unit/prompt-fence-inventory.test.ts > does not let <lane>'s payload draw its own fence` is what keeps that closed, and SEAL1/SEAL2 plant it open.
- Output (LLM10): safe markdown path; one enforced CSP (`src/proxy.ts`), scoped to
  the origins the app really fetches and pinned by
  `tests/unit/csp-scope.test.ts`, which re-derives the inline-style count and the
  host↔disclosure mapping every run. `style-src 'unsafe-inline'` and
  `connect-src *` remain and are stated here rather than glossed: the first is
  required by 45 `style={{}}` attributes across 33 files plus Next's own inline
  bootstrap script (nonces need a custom server this deployment does not have),
  and the second by the runtime model download.
- Rate limiting: **pluggable since 2026.2** (`src/lib/rate-limit-store.ts`).
  With `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` set, the per-IP
  per-route counter is one shared Redis key (`INCR` + `PTTL`, expiry set on the
  first hit), so the ceiling is the advertised one and not "limit × instances";
  without them, the in-process `Map` is the store and is exact for a single
  instance. A store failure degrades to that local counter (stricter, never
  open) and never returns 500 — `tests/unit/rate-limit-store.test.ts` pins all
  three paths. The per-caller daily AI budget (`user-budget.ts`) stays in memory
  and remains keyed on `session.id + client IP`.
- Browser code execution (2026.2): the SQL/Python sandbox runs **only in the
  candidate's tab** — DuckDB-Wasm and Pyodide inside Web Workers loaded from
  `/workers/*.js` (static same-origin assets, engines fetched from jsDelivr at
  first Run). No candidate code, table or result crosses the network; there is
  no server-side interpreter, no `eval` on the server, and no new endpoint. Each
  run is hard-bounded at 5 s by terminating the worker (a busy loop never returns
  to the event loop), and responses are rebuilt through `sanitizeSandboxResponse`
  before reaching React or the Rubric envelope (row/column/string caps). The CSP
  is unchanged: `worker-src 'self' blob:`, `script-src` already allows the CDN
  for Monaco, and the DuckDB runtime's own worker is created from a blob.
- AI-assisted (Agentic) mode: the in-room assistant is a **deterministic
  simulator**, not a second model endpoint — its answers come from
  `src/lib/agentic/traps.ts`, so a run costs no tokens and cannot leak the
  transcript to a provider. The audit log (candidate prompt, bounded reply,
  observed insert/run/edit/note) is written to the interview row
  (`copilot_audit`, migration 013) under the same owner policies as the rest of
  the row; it is capped at 40 entries and every field is length-bounded on read
  and on write. It is evidence for the `ai_collaboration_and_audit` dimension,
  never a hiring signal on its own.
- Secrets/PII: 0 secret hits; server-only keys (import-graph verified); PII-free structured logs (`requestId/aiCallId/sessionId/latency/provider/model/tokens/retries`, never raw resume/transcript/keys); JD-out-of-URL, transcript session-scoped.
- Deps: the gate is `npm run audit:deps` (`scripts/audit-deps.mjs`), and it splits the
  tree by reachability instead of by severity alone — a critical in the shipped tree
  fails with no exception path, while criticals in the developer tree must match
  `docs/audit/deps-critical.json` in both directions, so a new one cannot land
  undisclosed and a fixed one cannot linger as a claim about a risk the repo no
  longer carries. Counts are deliberately not restated here: they come from
  `npm audit --json`, and a number in prose is a number nobody can re-check.
  Historical triage notes (pre-split): sharp/onnx chains aliased out of the browser,
  never imported server-side; postcss/ws/uuid/etc. build/dev-nested — upgrade lane
  Next 16.3.4. SAST today = `tsc` strict + ESLint hooks + Zod I/O + POST-only surface
  test; CodeQL/Semgrep lane tracked for CI.
- The sibling app (`apps/dsa-web`) is a separate dependency tree and now gets the same
  rule rather than a weaker copy of it: `npm run audit:deps:dsa` audits it through the
  shipped/developer split against `docs/audit/deps-critical-dsa-web.json`, and
  `.github/workflows/dsa.yml` runs that and writes both the verdict and the raw
  `npm audit` text into the job summary. It used to be a bare
  `npm --prefix apps/dsa-web audit --audit-level=critical`, which could not tell a
  runner-only advisory from a deployed one — so a devDependency in the test runner
  blocked a docs-only PR exactly like a critical in shipped code, and the whole
  artefact of the red was "exit code 1". The `next/og` exposure that first turned this
  step red is closed (the app is on `next@16.3.8`, outside GHSA-vcvr-r3jv-pc5j); what
  the register discloses today is test-tree only, and the shipped-tree half still has
  no exception path.
