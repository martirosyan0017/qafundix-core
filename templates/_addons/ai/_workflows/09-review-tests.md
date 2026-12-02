---
modules: [web, mobile, api, database]
---

# Review automation code

**Use when:** reviewing a pull request or your own change before handing it over.

## Check, in this order

1. **Correctness:** each test checks one behaviour, and its assertions can actually fail.
   Expected values come from requirements, not from the app's current output.
2. **Evidence:** every new selector, endpoint, column and expected value has a source
   (ask for it if the description does not say).
3. **Structure:** locators and requests live in page, screen and service objects; assertions live
   in tests; nothing is duplicated that already exists.
4. **Stability:** no fixed sleeps, no order dependence, own data, cleanup present.
5. **Safety:** no secrets, no production URLs, no weakened tests (skips, `.only`, removed
   assertions, loosened schemas, raised timeouts without a reason).
6. **Conventions:** names, tags (`@regression` on all), files in the right folders
   (see `.qafundix/conventions.md`).

## Validate

```bash
npm run typecheck
npm run lint
npm run format:check
npm run test:smoke
```

## Output

A list of findings, each with file and line, severity (blocker / should fix / suggestion), and a
concrete fix. Say what you ran and what you could not run.
