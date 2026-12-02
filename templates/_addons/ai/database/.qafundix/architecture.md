# Architecture

```text
tests/*.test.ts ──uses──▶ src/db.ts (createTestDatabase from qafundix/database)
      │                        │
      │                        └── safety guard: no NODE_ENV=production, test-looking names only
      ├── src/data/ (insert helpers, seed)        └── pg Pool (DATABASE_URL)
      └── assertions: expectRowCount, expectColumns, expectTableExists, expectMigrationsApplied
```

| Layer        | Responsibility                                        | Must not                                    |
| ------------ | ----------------------------------------------------- | ------------------------------------------- |
| Tests        | One rule each, inside `db.rollbackAfter` when writing | Leave data behind or depend on another test |
| `src/db.ts`  | The one pool for the test file                        | Be created per test                         |
| Data helpers | Insert valid rows with unique values                  | Hard-code ids                               |

## Safety

`createTestDatabase()` refuses `NODE_ENV=production` and any database whose name does not look
like a test database (`*_test`, `qa_*`, `*_ci`, …) unless listed in `QAFUNDIX_DB_ALLOW`.
`rollbackAfter` runs a test in a transaction that is always rolled back, so writes, and even
created tables, disappear. There is no "delete everything" helper on purpose.

## Reports

| Output                   | Where                           |
| ------------------------ | ------------------------------- |
| Console                  | spec reporter                   |
| JUnit XML                | `reports/junit.xml`             |
| SQL lines (never values) | console, with `LOG_LEVEL=debug` |

## What QAFundix adds, and what it leaves to others

QAFundix adds the safety guard, `rollbackAfter`/`transaction`, `query`/`one`/`maybeOne`, `seed`
and the schema/data assertions. SQL is PostgreSQL's, the driver is node-postgres (`pg`), and the
runner is Node's built-in `node:test`.
