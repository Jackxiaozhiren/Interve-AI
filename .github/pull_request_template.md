## What changed

<!-- One paragraph. What behaviour is different after this diff? -->

## Why

<!-- The problem, the audit finding, or the issue. Link it: Fixes #123 -->

## Gates

- [ ] `npm run verify` green (paste the last few lines)
- [ ] If a guard changed: which one, and why its old reading was wrong
- [ ] If a scoring/eval path changed: evidence + uncertainty preserved, `npm run test:eval` run
- [ ] If DB changed: new additive migration + rollback header + entry in `supabase/migrations/README.md`
- [ ] If docs changed: every number in the new prose is re-derivable, or says where it is derived

## Scope

- [ ] One concern only (no drive-by refactors)
- [ ] No test deleted, skipped, or loosened to reach green
- [ ] AI-assisted diff reviewed line by line (say so below if applicable)

## Notes for the reviewer

<!-- Screenshots, request ids, or the one thing you are least sure about. -->
