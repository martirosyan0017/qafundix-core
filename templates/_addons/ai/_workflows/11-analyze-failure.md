---
modules: [web, mobile, api, database]
---

# Analyze a failed test run

**Use when:** a test failed locally or in CI.

## Evidence first (read before changing anything)

- The full error message and stack, and the failing step.
- The artifacts: HTML report, trace, screenshot, video (web), `reports/failures/` and
  `reports/logs/` (mobile), the logged request line (api, `LOG_LEVEL=debug`), the SQL line (db).
- Whether it fails every time: run the single test again, then 5 times
  (Playwright: `--repeat-each=5`).

## Classify

| Category    | Typical signs                                                  | Action                                                    |
| ----------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| Product bug | Behaviour differs from the requirement                         | Report it with steps and evidence; do not change the test |
| Test bug    | Wrong locator, data, or expectation in the test                | Fix the test, with evidence for the new value             |
| Environment | Network, service down, wrong config, missing browser or device | Fix the environment (`npm run doctor`)                    |
| Flaky       | Passes on retry                                                | Follow `12-debug-flaky-test.md`                           |
| Test data   | Collisions, leftovers, missing setup                           | Make data unique and cleaned up                           |

## Steps

1. Reproduce with the single-test command, read the artifacts, classify.
2. State the root cause in one sentence, with the evidence.
3. Fix only what the classification says.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run the fixed test on its own (adapt the path), then `npm run test:smoke`.

## Never

- Change an expected value to match a product bug.
- Add a retry, skip or longer timeout instead of finding the cause.
