---
modules: [web, mobile, api, database]
---

# Improve test coverage

**Use when:** asked what is missing, or before a release.

## Evidence first

- The list of requirements, user stories or endpoints for the area (`@req:` tags link tests to
  them).
- The existing tests for the area (by `@feature:` tag).

## Steps

1. Build a matrix: requirement or rule × existing tests. Mark each cell covered / partly / not.
2. For the gaps, rank by risk: `@critical` paths and money, security and data-loss rules first.
3. Check each gap for missing negative and boundary cases (`02-…` and `03-…` workflows).
4. Propose new tests at the lowest level that proves the rule; list them before writing them.
5. After approval, write them with the creation workflows and tag them `@req:<id>`.

## Validate

```bash
npm run typecheck
npm run lint
npm run test:regression
```

## Output

The matrix, the ranked gap list, and the tests added (with their requirement ids).

## Never

- Count tests as coverage without checking what they assert.
- Add tests whose expected values you could not source.
