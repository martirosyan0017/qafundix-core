# AGENTS.md: {{projectName}}

{{moduleTitle}} project: PostgreSQL + node-postgres + Node's test runner + TypeScript, built on
QAFundix (`qafundix/database`). Instructions for AI coding agents (Claude Code reads this
through `CLAUDE.md`; Codex, Cursor and GitHub Copilot read it directly).

## Rules

1. **Evidence first.** Never invent tables, columns, constraints or expected values. Read them
   from the migrations or the test database (`information_schema`), and from the requirements.
   If evidence is missing, stop and ask.
2. **Never weaken tests** to make them pass: no deleting tests or assertions, no `test.skip` or
   `test.only`, no loosened expectations.
3. **Safety.** Never disable the QAFundix database guard, never set `NODE_ENV=production`,
   never add a production database to `QAFUNDIX_DB_ALLOW`, never write `DELETE`/`TRUNCATE`/`DROP`
   on existing data. Tests that write run inside `db.rollbackAfter`.
4. **No secrets** in code, logs or commits. The connection comes from `DATABASE_URL` in `.env`.
5. **Validate** with the commands under "Done means" and report the results honestly.

## Where things go

| What                                | Where                                               |
| ----------------------------------- | --------------------------------------------------- |
| Shared connection pool              | `src/db.ts` (one `createTestDatabase()`)            |
| Data helpers (insert test rows)     | `src/data/`                                         |
| Example schema (temporary tables)   | `src/schema.ts`; real projects use their migrations |
| Tests (`node:test`, tags in titles) | `tests/<feature>.test.ts`                           |
| Local database                      | `compose.yaml` (`npm run db:up`)                    |
| Settings                            | `.env` (git-ignored), documented in `.env.example`  |

## Database rules

- Values always as parameters (`$1`, `$2`), never inside the SQL text.
- Writes inside `db.rollbackAfter(async (session) => …)`; use `seed` for test rows.
- Check structure with `expectTableExists`, `expectColumns`, `expectMigrationsApplied`, and data
  with `expectRowCount` or `session.one` + `assert`.
- Each test file has `before(() => db.waitUntilReady())` and `after(() => db.close())`.
- Tags in titles: every test `@regression`; the fastest critical ones also `@smoke`.

## Commands

{{commands}}

Run one file: `{{runOneTest}}`. Run one test: add `--test-name-pattern="<title>"`.

## Workflows

Open the matching guide before the task:

{{workflows}}

More: `.qafundix/architecture.md`, `.qafundix/conventions.md`, `.qafundix/examples.md`,
`.qafundix/troubleshooting.md`.

## Done means

1. `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
2. The new or changed tests pass on their own, then `npm run test:smoke`, against a test database.
3. Your summary lists the commands you ran, their results, and anything you could not verify.
