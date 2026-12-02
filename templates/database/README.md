# {{projectName}}

PostgreSQL tests with [node-postgres](https://node-postgres.com), Node's built-in test runner and
[QAFundix](https://github.com/martirosyan0017/qafundix-core).

## Run

You need a PostgreSQL test database. The included `compose.yaml` starts one with Docker:

```bash
npm install
npm run db:up        # starts PostgreSQL in Docker (stop it with npm run db:down)
npm run doctor       # checks DATABASE_URL, the safety guard and the connection, with fixes
npm run test:smoke   # the fast @smoke tests
npm test             # every test
```

Also: `npm run test:regression`, `npm run test:debug` (one file at a time, spec output),
`npm run typecheck`, `npm run lint`, `npm run format`. Run one file:
`npx tsx --test tests/customers.test.ts`.

No Docker? Create an empty database whose name ends in `_test` on any PostgreSQL 14+ server and
set `DATABASE_URL` in `.env`.

Helpers from `qafundix/database`: `seed` (insert test rows), `expectRowCount`,
`expectTableExists`, `expectColumns`, `expectMigrationsApplied` (see `tests/schema.test.ts`).

## Safety first

The tests can never touch production by accident. Before connecting, QAFundix checks:

1. `NODE_ENV` is not `production`.
2. The database name looks like a test database: it contains a word such as `test`, `qa`,
   `ci`, `e2e`, `dev`, `local` or `sandbox` (`shop_test`, `qa_orders`, …).

Anything else is refused with a clear message. To use another database on purpose, list it in
`QAFUNDIX_DB_ALLOW`. Logs show host, port, database and user, never the password.

## Settings

Settings live in `.env` (created from `.env.example`; git ignores it):

| Variable            | Meaning                                                          |
| ------------------- | ---------------------------------------------------------------- |
| `DATABASE_URL`      | `postgres://user:password@host:5432/name_test`                   |
| `QAFUNDIX_DB_ALLOW` | Extra allowed database names, comma-separated                    |
| `LOG_LEVEL`         | info (default); debug shows each SQL statement, never its values |

## Project layout

```
src/db.ts              the shared connection pool, with the safety check
src/schema.ts          example tables (temporary; use your real migrations instead)
src/data/              test data helpers
tests/                 the tests (tags in titles: @smoke, @regression)
compose.yaml           local PostgreSQL in Docker
```

## Clean tests without cleanup code

```ts
await db.rollbackAfter(async (session) => {
  await insertCustomer(session);
  // … assertions …
}); // everything above is rolled back, even created tables
```

- `db.rollbackAfter(fn)`: runs `fn` in a transaction and always rolls it back. Use it for every
  test that writes data.
- `db.transaction(fn)`: commits. Use it only for data that must stay, such as seed data in a
  dedicated test database.
- `db.query`, `db.one`, `db.maybeOne`: always pass values as parameters (`$1`, `$2`), never
  inside the SQL text.

## Reports

Results print to the console, JUnit XML is written to `reports/junit.xml`, and the QAFundix
dashboard to `reports/qafundix/latest/index.html` (`npm run dashboard` opens it; earlier runs stay in
`reports/qafundix/runs/`).

Your own logo and colours on the dashboard: put `logo.svg` and `favicon.svg` in `branding/`, or see
[dashboard branding](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md#branding-and-settings).

## Working with an AI agent

If the project has `AGENTS.md`, Claude Code, Codex, Cursor and GitHub Copilot follow its rules
(including the database safety rules) and the guides in `.qafundix/workflows/`. If it has
`.github/workflows/tests.yml`, CI starts a throwaway PostgreSQL next to the job.
