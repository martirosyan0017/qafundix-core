---
modules: [web, mobile, api, database]
---

# Find duplicated tests

**Use when:** the suite grew and runs slower than it should, or before adding tests to a feature.

## Steps

1. List tests per feature: `grep` for the `@feature:` tags and test titles.
2. Group tests that exercise the same rule with the same kind of input. Look for:
   - the same steps and assertions with only cosmetic differences,
   - a UI test that only re-checks what an API or DB test already proves,
   - copies of setup code that belongs in a fixture, builder or helper.
3. For each group, propose: keep one, convert the rest into data rows of one data-driven test,
   or move the check to a lower level.
4. List the exact tests to change and what coverage each change keeps.

## Validate

Before and after the change: the same rules are covered, and

```bash
npm run typecheck
npm run lint
npm run test:regression
```

passes with the same or fewer tests.

## Never

- Delete a test without showing which remaining test covers the same rule.
- Merge tests in a way that hides which case failed (keep the case in the title).
