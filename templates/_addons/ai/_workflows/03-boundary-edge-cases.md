---
modules: [web, mobile, api, database]
---

# Generate boundary and edge cases

**Use when:** an input has limits (length, amount, count, date range) or several conditions
combine.

## Evidence first

- The documented limits: minimum, maximum, step, allowed values. Never assume a limit.

## Steps

1. **Boundary Value Analysis** for each numeric limit, with QAFundix:
   ```ts
   import { boundaryValues } from 'qafundix';
   for (const { value, valid, label } of boundaryValues({ min: 1, max: 100 })) { … }
   ```
   It returns below-min, min, above-min, below-max, max and above-max, each marked valid or not.
2. **Equivalence Partitioning** for categories: `equivalenceClasses({ adult: { valid: true,
examples: [30] }, minor: { valid: false, examples: [17] } })`. One example per class is enough.
3. **Decision tables** when rules combine: `decisionTable({ member: [true, false], total: [50,
150] }, ({ member, total }) => …)`. Write `decide` from the requirement, not from the code.
4. Edge cases worth one test each when relevant: empty, whitespace, very long, unicode and
   right-to-left text, leading zeros, time zones and daylight saving, concurrent edits.
5. One data-driven loop per technique; the case label goes into the test title.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run the changed file on its own first (adapt the path).

## Never

- Change `valid` or an expected value because the app behaves differently: report it as a bug.
