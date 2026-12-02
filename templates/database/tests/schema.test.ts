import { after, before, test } from 'node:test';
import { expectColumns, expectRowCount, expectTableExists, seed } from 'qafundix/database';
import { db } from '../src/db.js';

before(() => db.waitUntilReady());
after(() => db.close());

// Schema and data checks with QAFundix's database assertions. The table is created inside
// rollbackAfter, so it exists only for this test. With your real schema, skip the CREATE TABLE
// and check the tables your migrations created.
test('the products table has the expected columns @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await session.query(
      'CREATE TABLE products (id serial PRIMARY KEY, sku text NOT NULL UNIQUE, price_cents integer NOT NULL)',
    );

    await expectTableExists(session, 'products');
    await expectColumns(session, 'products', {
      id: 'integer',
      sku: 'text',
      price_cents: 'integer',
    });
  });
});

test('seeded rows can be counted and filtered @smoke @regression', async () => {
  await db.rollbackAfter(async (session) => {
    await session.query(
      'CREATE TABLE products (id serial PRIMARY KEY, sku text NOT NULL UNIQUE, price_cents integer NOT NULL)',
    );

    await seed(session, 'products', [
      { sku: 'QA-1', price_cents: 500 },
      { sku: 'QA-2', price_cents: 1500 },
      { sku: 'QA-3', price_cents: 2500 },
    ]);

    await expectRowCount(session, 'products', 3);
    await expectRowCount(session, 'products', 2, { where: 'price_cents >= $1', params: [1000] });
  });
});
