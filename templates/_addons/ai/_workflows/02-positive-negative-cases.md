---
modules: [web, mobile, api, database]
---

# Write positive and negative test cases

**Use when:** a scenario list exists (see `01-analyze-requirements.md`) and needs concrete cases.

## Evidence first

- The requirement and its validation rules (formats, required fields, limits, permissions).
- The existing page, screen, client or data helpers you will reuse.

## Steps

1. Positive cases: the valid inputs and states the requirement names. One test each.
2. Negative cases, one rule broken per test:
   - required value missing,
   - wrong format or type,
   - not allowed for this user, role or state,
   - duplicate or conflicting data.
3. For each negative case, write the **expected error from the requirement** (message, status
   code, field marker). If the requirement does not say, ask; do not copy the app's behaviour.
4. Name tests by behaviour: `rejects an email without @`, not `test negative 3`.
5. Tag: `@regression` on all; `@smoke` only on the main positive case.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run the new file on its own (adapt the path), then `npm run test:smoke`.

## Never

- Assert only "no error happened" for a negative case: assert the specific rejection.
- Merge several broken rules into one test.
