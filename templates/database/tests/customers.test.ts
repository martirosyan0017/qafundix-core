import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { insertCustomer } from '../src/data/customers.js';
import { db } from '../src/db.js';
import { createExampleSchema } from '../src/schema.js';

before(() => db.waitUntilReady());
after(() => db.close());

// Each test runs inside `rollbackAfter`: whatever it creates is rolled back at the end, so tests
// never leave data behind and never depend on each other. No cleanup code is needed.

test('stores a new customer @smoke @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await createExampleSchema(session);

    const customer = await insertCustomer(session, { name: 'Ada' });
    const stored = await session.one<{ name: string }>('SELECT name FROM customers WHERE id = $1', [
      customer.id,
    ]);

    assert.equal(stored.name, 'Ada');
  });
});

test('rejects a duplicate email @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await createExampleSchema(session);
    const first = await insertCustomer(session);

    await assert.rejects(insertCustomer(session, { email: first.email }), /duplicate key/);
  });
});

test('rejects an order with a negative total @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await createExampleSchema(session);
    const customer = await insertCustomer(session);

    await assert.rejects(
      session.query('INSERT INTO orders (customer_id, total_cents) VALUES ($1, $2)', [
        customer.id,
        -100,
      ]),
      /check constraint/,
    );
  });
});

test('rollbackAfter leaves nothing behind, even a real table @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await session.query('CREATE TABLE qafundix_rollback_demo (id integer)');
    await session.query('INSERT INTO qafundix_rollback_demo VALUES (1)');
  });

  // PostgreSQL rolls back table changes too, so the table never became visible to anyone else.
  const row = await db.one<{ exists: boolean }>(
    "SELECT to_regclass('public.qafundix_rollback_demo') IS NOT NULL AS exists",
  );
  assert.equal(row.exists, false);
});
