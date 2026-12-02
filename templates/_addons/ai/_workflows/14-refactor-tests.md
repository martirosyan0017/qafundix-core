---
modules: [web, mobile, api, database]
---

# Refactor existing automation

**Use when:** code is duplicated, hard to read, or does not follow the project structure.

## Rules

- Behaviour stays the same: the same tests, the same assertions, the same coverage.
- Small steps, each one validated.

## Steps

1. Run `npm run test:regression` (or the affected files) first and note the result. If it is not
   green, stop: fix or report failures before refactoring.
2. Pick one smell: repeated locators or requests (move into page, screen or service objects),
   repeated setup (fixture or builder), long tests (split by behaviour), magic values (data files).
3. Change one thing, then run the affected tests.
4. Repeat. Keep each commit focused on one smell.

## Validate

```bash
npm run typecheck
npm run lint
npm run format:check
npm run test:regression
```

The same tests pass before and after (compare counts in the report).

## Never

- Change an assertion or expected value during a refactor.
- Rename tests in a way that breaks tag selection (`@smoke`, `@regression`).
