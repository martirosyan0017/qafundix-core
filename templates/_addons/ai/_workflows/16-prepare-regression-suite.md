---
modules: [web, mobile, api, database]
---

# Prepare a regression suite

**Use when:** planning a release run, or the nightly suite needs cleaning up.

## Steps

1. Check tagging: every test has `@regression`; `@smoke` is a small, fast set (a few minutes
   at most) covering the critical paths; `@critical` marks release blockers.
2. List what changed in the release (tickets, changed areas) and make sure their
   `@feature:` / `@req:` tests are in the run.
3. Remove noise: fix or report flaky tests (`12-debug-flaky-test.md`), remove duplicates
   (`10-find-duplicate-tests.md`). Never hide them with skips.
4. Check the run setup: environment variables for the target environment, test data available,
   enough parallelism (web: sharding in `.github/workflows/tests.yml`).
5. Run it and summarise: total, passed, failed by category (product bug, test bug,
   environment, flaky), duration, and links to the reports.

## Validate

```bash
npm run typecheck
npm run lint
npm run test:smoke
npm run test:regression
```

## Output

The run summary above, plus the list of tests that need attention and why.
