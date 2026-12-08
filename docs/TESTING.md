# TESTING

Pyramid: unit → integration → API/DB/RLS → AI eval → E2E → a11y → visual regression → security.

| Lane | Command | What it proves |
|---|---|---|
| Unit | `npm run test:unit` | registry static guards, rubrics, contracts, state rules, coverage, drills, progress, i18n parity, audio pure fns |
| Content bank | `npm run content:validate` | every `content/rubrics/*.json` and `content/cases/*.json` against `content/schema/`, plus the cross-file rules a schema cannot state (anchors present at every level, each case's track resolvable, each case's `typeIds` real, ML/SWE cases wiring a tool) |
| Integration | `npm run test:integration` | 401×17, 400/413/429 matrices, session forge matrix, RLS static contract, truthfulness (no Math.random metrics), prohibitions (no hire/culture/emotion), mock contracts, eval datasets, loop contracts, proxy guards |
| AI eval | `npm run test:eval` | keyless: dataset contracts + metric math (live suites self-skip, exit 0); free live: `npm run test:eval:free` (≤3 flash calls, needs free `ZHIPU_API_KEY`); full keyed: 31+3 calls nightly/manual on free quota (1-concurrency), never per-PR |
| E2E smoke | `npm run test:e2e:smoke` | The spec files the script itself names (`tests/unit/ci-lane-claims.test.ts` derives which lane collects which title, so this row does not carry a count that can rot), on `chrome-1280x720` with fake media devices; `chat.spec.ts` self-skips without `E2E_MOCK` and is collected by the journey lane instead. **A local run is not CI's run**: `playwright.config.ts` uses one worker and two retries under `CI` and Playwright's default worker count with no retries locally, and reuses any dev server already holding :3000 when not in CI, so a single spec failing inside a local lane needs the `CI=true` single-worker control before it reads as a regression — two have (`docs/audit/V11_REGISTER.md` V11-20), and both pass alone; a third that looked like the same story was the spec's own weak signal, not the schedule (V11-21). |
| E2E axe | `npm run test:e2e:axe` | axe serious/critical scan of `/`, `/login`, `/setup` and the interview room, with Next's dev overlay read first — its own shadow text is printed as `[dev-issues] <url> :: …`, which is what makes a harness complaint nameable — and then hidden so its pill is not counted as product text; the same file's two snapshot legs run as their own lane below, so a picture that drifts cannot mask the a11y verdict. Nodes axe files as `incomplete` are not discarded: anything whose foreground **and** background axe resolved but scored under its own expected ratio fails the lane (axe withholds a failing one-character node from `violations` — see `docs/audit/V11_REGISTER.md` V11-14), and what is left is ratcheted per reason key, not per total |
| E2E visual | `npm run test:e2e:visual` | the landing hero and the login card against committed baselines, `animations: disabled`, Next's dev overlay hidden by a document rule whose two assertions prove it is mounted and unpainted (masking it put harness pixels in the baseline, and a mask over a zero-area box covers nothing — PR #147). Budget 400 px. Playwright keys baseline filenames by host platform, so CI compares `*-linux.png` and a local dev compares `*-darwin.png`; both pairs are committed. The ubuntu pair comes from `gh workflow run visual-baselines.yml` (dispatch-only, uploads an artifact, never commits) |
| E2E desktop geometry | `npm run test:e2e:desktop` | §12.13 S4 criterion ③. `tests/e2e/desktop-width.spec.ts` measures `/dashboard`, `/setup` and the interview room at `chrome-1440x900` and `chrome-1920x1080` and asserts three things a wide screen can break silently: no content past the viewport edge, a `<main>` at least half the viewport wide (a phone column centred in 1440 is the collapse this catches), and the room's stage composer ending before the transcript column starts. The room arm is conditional by design: the desktop lane has no seeded session, so when the room does not reach its composer the overflow reading still applies and the column reading skips with that reason — the mock lane is where a full room exists. Geometry, not baselines — the visual lane already owns "unchanged", and a wide-screen pair would be two more images to re-bless |
| E2E journey | `npm run test:e2e:mock` | `mock-journey.spec.ts` + `chat.spec.ts` + `settlement-unsaved.spec.ts` + `report-first-screen.spec.ts`, keyless against a dev server booted with `AI_MOCK=1`. The third is P0-1's check: the settle write is forced to 500 once, and the spec requires the room to say "这次记录没有保存" with a retry that lands on a report carrying the evaluation. The fourth is P0-2's: a seeded row whose quote the transcript contains must open the report with three cited improvements on the first screen, and its citation must mark the cited turn |
| Full E2E (local only) | `npm run test:e2e` | 13-project matrix (chrome/edge/firefox/safari × 3 viewports, plus `phone-390x844` for the geometry spec). **Not a CI lane, and not one that could be**: the workflow installs chromium only, `chrome`/`edge` select proprietary channels and `safari` maps to WebKit, and at the smoke lane's measured 5.4 s/test on the single CI worker the matrix's executions need ~38 min against a 30-min job ceiling |
| a11y | `npm run test:a11y` | convenience wrapper for `accessibility.spec.ts` alone; CI already gets that file through smoke. Full AT pass tracked |
| Security | `npm run audit:deps`, secret scan, gateway/upload/abuse suites | `audit:deps` splits the tree by reachability: zero criticals in the shipped tree (no exception path), and the developer tree's criticals must equal `docs/audit/deps-critical.json` in both directions. Live counts come from `npm audit --json` and are not restated here. 0 secret hits; abuse extras green |
| Perf | Lighthouse + `scripts/perf-probe.mjs` | `/` 92/100/100/100; misses explained in `docs/audit/PERF_REPORT.md` |

### Which checks a PR shows, and which of them this repo controls

A green check list is not a green gate. Two of the checks a reviewer sees on every
PR are posted by GitHub Apps installed on the account, not by anything in this tree,
and one of them cannot fail on `main` at all — so this table says which lane a
regression actually has to pass through. `tests/unit/ci-lane-claims.test.ts` reads
`.github/workflows/` and fails if a job appears here that the workflows do not
define, or a workflow defines a job that is not accounted for here.

| Check name | Comes from | Blocks a merge? |
|---|---|---|
| `gate` | `ci.yml` → `npm run verify` then `npm run falsify` | yes |
| `free-eval-smoke` | `ci.yml` | yes |
| `Analyze (javascript-typescript)` | `codeql.yml` | yes |
| `dsa` | `dsa.yml` | yes |
| `content-gate` | `validate-case-pr.yml` → `content:validate`, `eval:agentic-traps:dry`, the content unit tests and the registry checks | yes, on any PR that touches `content/`, the case bank or the scenario-pack registry |
| `nightly` | `nightly-eval.yml` | scheduled; not per-PR |
| `capture` | `visual-baselines.yml` | dispatch-only, uploads an artifact, never commits |
| `Vercel` | **not this repo** — a deployment status, not a test result | no |
| `SonarCloud Code Analysis` | **not this repo** — no Sonar wiring exists in the tree (no workflow, no `sonar-project.properties`) | PRs evaluate a quality gate; on `main` it reports `neutral`, and the project gate status read on 2026-10-15 was `NONE` with zero conditions, so it cannot block a push there |

### Specs no CI lane collects

`tests/unit/ci-lane-claims.test.ts` enumerates every `*.spec.ts` under `tests/`,
subtracts the files each CI command names, and fails on any remainder not listed
here — so a new spec cannot join the silent majority. Delete a row once its file
is wired in; the guard fails on stale rows too.

| Spec (tests) | Why it is not collected |
|---|---|
| `tests/keyboard.spec.ts` → "mic button is keyboard-operable" (1) | Failed on its first-ever runner execution after being added to smoke. The mic button is `disabled={!modelsReady \|\| isLoading}`, so Enter is swallowed until the Whisper worker reports ready, and on a cold runner that never happened inside the budget; the test previously asserted only *visibility*, which a disabled button satisfies. Its three sibling tests do pass on the runner and are collected by `npm run test:e2e:keyboard`. Whether `modelsReady` is reachable in CI at all is still open — no other CI test has ever started a recording. |
| `tests/e2e/core-visual-consistency.spec.ts` (1) | Contains zero assertions: it navigates, writes PNGs under `artifacts/`, and logs PASS/ERROR. It cannot fail for a product reason, so collecting it would buy runtime rather than coverage. |
| `tests/demo-scorecard.spec.ts` (2) | V2 keyless demo / scorecard journey added outside any CI command. Run locally with `npx playwright test tests/demo-scorecard.spec.ts`; this row keeps the gap visible until a smoke lane names the file. |

Golden journey: Signup→Setup→resume+JD→Preflight→answer→complete→analysis→Replay→Drill→delete-session. `testMatch:**/*.spec.ts` keeps Playwright off vitest files. `E2E_MOCK=1` runs `tests/mock-journey.spec.ts` keyless.

### A spec whose verdict follows the browser's Supabase env

`tests/interview-flow.spec.ts` signs in with `loginAs()`, which mints only the app's own session
cookie. `stampOwner()` refuses to write an ownerless `interviews` row — policy, not a bug — so the
spec's outcome depends on which persistence path the browser bundle takes:

| dev server env | smoke result |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` absent — the shape every CI `gate` step uses, since `.github/workflows/ci.yml` passes only `CI: true` to `test:e2e:smoke` | passes |
| `NEXT_PUBLIC_SUPABASE_URL` present via `.env.local` on a developer machine | fails on the room assertion with `refusing to write "interviews": there is no Supabase auth session to own the row` |

Measured on the same commit both ways (2026-10-05): emptying the two variables in the server's
process env gives `npx playwright test tests/interview-flow.spec.ts --project=chrome-1280x720`
→ `1 passed`; with `.env.local` in force the same command fails at
`tests/interview-flow.spec.ts:68`. `tests/interview.spec.ts`'s room test passes in both shapes, so
only this one file is env-split.

Read that local red as "this machine has credentials the runner does not", not as a code signal.
The durable fix is `seedSupabaseSession()` from `tests/helpers.ts`, which gives the browser a real
Supabase identity; it is deliberately not applied here, because that path cannot be observed green
on this machine — the local `.env.local` credentials are stale, and the REST calls they produce
answered `406` during the run recorded above — and a change nobody can verify is not a change to
make blindly.
