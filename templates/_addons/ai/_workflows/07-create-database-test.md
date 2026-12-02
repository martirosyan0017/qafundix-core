---
modules: [database]
---

# Create a database validation test

**Use when:** you need to check data integrity, constraints, migrations or what the application
wrote.

## Evidence first

- The table definitions from the migrations, or from the test database:
  `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = $1`.
- The rule to check, from the requirement (for example "an order total is never negative").

## Steps

1. New file `tests/<feature>.test.ts` with `before(() => db.waitUntilReady())` and
   `after(() => db.close())`.
2. Structure checks: `expectTableExists`, `expectColumns(session, 'orders', { total_cents:
'integer' })`, `expectMigrationsApplied(session, ['20260101_add_orders'])`.
3. Rule checks inside `db.rollbackAfter(async (session) => { … })`:
   - insert test rows with `seed` (values as parameters, unique where required),
   - try the forbidden change and `assert.rejects(…, /constraint name or message/)`,
   - count or read with `expectRowCount` / `session.one`.
4. Put `@regression` (and `@smoke` for one fast check) in each test title.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run the new file against a test database (`npm run db:up`), adapting the path.

## Never

- Write outside `rollbackAfter`, or `DELETE`/`TRUNCATE`/`DROP` existing data.
- Build SQL by joining values into the text.
- Point `DATABASE_URL` at a shared or production database.
