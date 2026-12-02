# Database testing: PostgreSQL

[← Back to README](../README.md)

## Create the project

```bash
npx qafundix create my-db-tests --module database
cd my-db-tests
npm run db:up      # PostgreSQL 17 in Docker; or set DATABASE_URL to your own test database
npm test
```

Installs: `qafundix`, `pg`, `tsx`, TypeScript, ESLint, Prettier. Tests run with Node's built-in
test runner. Nothing from Playwright or Mobile.

## Safety

`createTestDatabase()` checks the connection before it creates a pool and refuses:

1. `NODE_ENV=production`, always.
2. A database whose name does not look like a test database. Accepted names contain one of the
   words `test`, `tests`, `testing`, `qa`, `ci`, `e2e`, `dev`, `local` or `sandbox`, separated by
   `_` or `-` (`shop_test`, `qa-orders`, `app_ci`). To allow another name on purpose, list it in
   `QAFUNDIX_DB_ALLOW` (comma-separated) or `allowedDatabases`.

Refusals throw `DATABASE_UNSAFE_TARGET`. Messages, metadata and logs show host, port, database
and user, never the password.

QAFundix has no "delete everything" helper. Tests stay clean by rolling back instead.

## What `qafundix/database` gives you

```ts
import { createLogger } from 'qafundix';
import { createTestDatabase } from 'qafundix/database';

export const db = createTestDatabase({ logger: createLogger('db-tests') }); // reads DATABASE_URL
```

```ts
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { db } from '../src/db.js';

before(() => db.waitUntilReady()); // retries SELECT 1 while the server starts
after(() => db.close());

test('stores an order', async () => {
  await db.rollbackAfter(async (session) => {
    const { id } = await session.one<{ id: number }>(
      'INSERT INTO orders (total_cents) VALUES ($1) RETURNING id',
      [1999],
    );
    const order = await session.one('SELECT total_cents FROM orders WHERE id = $1', [id]);
    assert.equal(order.total_cents, 1999);
  }); // rolled back here: the database is exactly as before
});
```

| Method                  | Does                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| `query(sql, params)`    | Returns all rows                                                      |
| `one(sql, params)`      | Returns the only row; throws for 0 or more than 1                     |
| `maybeOne(sql, params)` | Returns the row or `undefined`; throws for more than 1                |
| `rollbackAfter(fn)`     | Runs `fn` in a transaction and always rolls back, even created tables |
| `transaction(fn)`       | Runs `fn` in a transaction and commits; rolls back if `fn` throws     |
| `waitUntilReady(ms?)`   | Waits until the server answers (default 30 s)                         |
| `close()`               | Closes the pool after the last test                                   |
| `target`                | `{ host, port, database, user }`, safe to log                         |

Always pass values as parameters (`$1`, `$2`), never inside the SQL text. At
`LOG_LEVEL=debug` each statement is logged with its row count and duration, never its values.

## Seeding and assertions

```ts
import {
  expectColumns,
  expectMigrationsApplied,
  expectRowCount,
  expectTableExists,
  seed,
} from 'qafundix/database';

await db.rollbackAfter(async (session) => {
  await seed(session, 'products', [
    { sku: 'QA-1', price_cents: 500 },
    { sku: 'QA-2', price_cents: 1500 },
  ]); // one parameterised INSERT … RETURNING *

  await expectRowCount(session, 'products', 1, { where: 'price_cents >= $1', params: [1000] });
  await expectTableExists(session, 'products');
  await expectColumns(session, 'products', { sku: 'text', price_cents: 'integer' });
});

await expectMigrationsApplied(db, ['20260101_create_products']); // schema_migrations.version by default
```

Table and column names are checked (plain names or `schema.table` only) and quoted, so they can
never inject SQL. Failures throw `DATABASE_ASSERTION_FAILED` with the table and the difference.

## Other databases

The database module is built for PostgreSQL. `TestDatabase` talks to its pool only through
`PoolLike` (`query`, `connect`, `end`), which is the extension point for other engines: a future
`qafundix/database/mysql` would supply its own pool adapter and identifier quoting, as an
optional dependency that PostgreSQL users never install.

## Problems

| Symptom                                  | Fix                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `does not look like a test database`     | Use a test database (`*_test`), or allow it with `QAFUNDIX_DB_ALLOW`     |
| `refuse to run with NODE_ENV=production` | Use `NODE_ENV=test`; production is never allowed                         |
| `ECONNREFUSED 127.0.0.1:5432`            | Start the database (`npm run db:up`) or fix the host and port            |
| `password authentication failed`         | Check the user and password in `DATABASE_URL`                            |
| `docker: command not found`              | Install Docker Desktop, or point `DATABASE_URL` at another test database |
