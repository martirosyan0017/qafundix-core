---
modules: [web, mobile, api, database]
---

# Generate test data

**Use when:** a test needs inputs: users, orders, files, records.

## Evidence first

- The validation rules for each field (format, length, uniqueness) from the requirement or
  schema. Generated data must be valid unless the test is a negative case.

## Steps

1. Use or extend a builder with overrides: `newUser({ role: 'admin' })`. Tests pass only the
   fields they care about.
2. Unique values for unique fields (emails with a UUID or `@faker-js/faker` if the project has the
   test-data add-on). Use the reserved domain `example.test` for emails.
3. Create data through the fastest supported route: API or `seed` before UI.
4. Clean up what the test created (`afterEach`, `rollbackAfter`).
5. With Faker, a failing run can be repeated with `FAKER_SEED=<number>` in `.env`.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run the tests that use the new data twice in a row: both runs must pass (no collisions).

## Never

- Use real personal data, production data or real payment details.
- Share mutable data between tests.
