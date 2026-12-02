---
modules: [web, mobile, api, database]
---

# Debug a flaky test

**Use when:** a test sometimes passes and sometimes fails, or CI marks it "flaky".

## Reproduce

- Web/API: `npx playwright test <file> -g "<title>" --repeat-each=20 --workers=4`, and with
  `--fail-on-flaky-tests` in CI.
- Mobile: run the spec several times; compare `reports/failures/` between runs.
- Database: run the file several times; then the whole suite (parallel files).

## Common causes and real fixes

| Cause                         | Fix                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------- |
| Acting before the UI is ready | Wait for the condition (web-first assertion, `waitForDisplayed`)             |
| Fixed sleeps                  | Replace with a condition (`waitFor` from qafundix for non-UI conditions)     |
| Shared or leftover data       | Unique data per test; cleanup in `afterEach` / `rollbackAfter`               |
| Order dependence              | Each test sets up what it needs; run the file with a single test to prove it |
| Ambiguous locator             | Make it specific to the intended element                                     |
| Animations, dates, randomness | Wait for the end state; control time and seeds (`FAKER_SEED`)                |
| Slow external dependency      | Mock it (`page.route`) or test it separately                                 |

## Validate

The repeat command above passes every time (for example 20 out of 20), then:

```bash
npm run typecheck
npm run lint
npm run test:smoke
```

## Never

- "Fix" flakiness with retries, longer timeouts or `test.skip`.
