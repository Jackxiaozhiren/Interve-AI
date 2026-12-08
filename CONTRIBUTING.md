# Contributing to Interve AI

Thanks for looking. This is a small codebase with an unusually strict truthfulness layer, so the fastest way to get a PR merged is to know what the gates measure before you write code.

## Before you start

1. Read [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/audit/REPOSITORY_TRUTH.md`](docs/audit/REPOSITORY_TRUTH.md). The last one is the evidence file: if it disagrees with the code, that is a bug worth reporting on its own.
2. For anything touching Next 16, read the chapter you are changing in `node_modules/next/dist/docs` rather than recalling an API from memory.
3. `cp .env.example .env.local`, fill `ZHIPU_API_KEY`, then run `npm run verify`. It must be green before you branch. It is keyless and free.

## The one rule that matters

**Never make a gate pass by weakening the gate.** Deleting a test, loosening an assertion, adding a file to an allowlist, or disabling a lint rule to get green is the failure mode this repository is built to resist. If a guard is wrong, fix the guard *and* explain in the PR why the old guard was measuring the wrong thing.

The corollary: when you change behaviour, expect to change the test that pins the old behaviour in the same commit. That is normal here, not a red flag.

## Contributing a scenario

The fastest useful contribution is a scenario. Three commands:

```bash
npm run pack:create -- --slug=my-case --domain=quant-finance
# replace every FILL_ME marker (the validator rejects the file until you do)
npm run content:validate && npm run eval:agentic-traps:dry
```

A scenario is a JSON file under `content/cases/`, registered in
`src/lib/case-bank.ts` (the scaffolder does the registration). It needs a real
decision someone owns, 8–15 rows of sample data at a stated grain, one named
flaw, a Copilot artifact that is plausible and wrong, and a rubric anchor for
each level. If the case belongs to a new field of practice it also needs a pack
in `content/packs/`, a rubric in `content/rubrics/`, and a line in
`src/lib/scenario-packs.ts`.

`.github/workflows/validate-case-pr.yml` runs those gates on the PR, plus a
check that every new case file is reachable from the typed registry.

## What each kind of change needs

| Change | Required alongside it |
|---|---|
| Any scoring / evaluation change | Evidence + uncertainty preserved in the schema; `npm run test:eval` (keyless) run; a note in the relevant `docs/audit/*_REPORT.md` |
| Any API route change | Zod I/O, session/auth path, byte cap, rate limit, `x-request-id`, PII-free log line, and tests for 400/401/413/429 |
| Any DB change | A new additive migration file — never edit history. Rollback header inside the file, entry added to `supabase/migrations/README.md` |
| Any UI copy change | Run the claim guards: `npx vitest run tests/unit/no-unverifiable-claims.test.ts tests/unit/user-facing-numbers.test.ts tests/unit/ui-copy-is-chinese.test.ts` |
| A new rubric or benchmark case | `npm run content:validate` green; schema in `content/schema/`; anchors 1–5 with no gaps; `npm run eval:agentic-traps:dry` if it ships a trap |
| A new scenario pack | Pack metadata in `content/packs/`, a domain rubric in `content/rubrics/`, at least three cases, and registration in `src/lib/scenario-packs.ts` |
| A dependency PR | `npm run audit:deps`; shipped tree keeps its zero-critical bar |

## Local gates

```bash
npm run content:validate   # JSON Schema check on content/
npm run facts:check        # ratchet: counts may only move down unless re-adjudicated in the PR
npm run lint
npm run typecheck
npm test                   # unit + integration
npm run build
npm run verify             # all of the above, in order
```

Browser lanes (`npm run test:e2e:smoke`, `npm run test:a11y`) need a Chromium install: `npm run e2e:install-browser`. They are worth running for anything that touches routing, the interview room, or the report.

## Pull requests

- One concern per PR. A refactor plus a behaviour change plus a copy rewrite is three PRs.
- Describe what you measured, not what you intended. "`npm run verify` green; `/demo` renders three evidence quotes for the ds-strategy case" beats "improved UX".
- If you touched a guard, say which one and why its old reading was wrong.
- If the PR is generated with AI assistance, say so in the description. It is not disqualifying; an unreviewed diff is.

## Commit messages

Short imperative subject, then a body that explains the *why* when it is not obvious. Reference the audit finding or issue if there is one. No emoji.

## Reporting a problem

- Security issues: do not open an issue. See [`SECURITY.md`](SECURITY.md).
- Anything else: use the issue templates. A bug report with the exact route, the request id from the response, and what you expected is worth ten "it doesn't work" reports.
- Claims in the README or docs that no longer match the code are high-value reports. This repository treats a stale claim as a defect, not as cosmetic drift.

## Code of conduct

Be direct about code and generous about people. Critique the diff, not the author.
