import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { db, logger } from '../src/db.js';

before(async () => {
  // The server may still be starting, for example in CI. SELECT 1 is safe to repeat.
  await db.waitUntilReady();
  // `target` has host, port, database and user, but never the password: safe to log.
  logger.info('Connected', { ...db.target });
});

after(() => db.close());

test('the database answers queries @smoke @regression', async () => {
  const row = await db.one<{ answer: number }>('SELECT 40 + 2 AS answer');

  assert.equal(row.answer, 42);
});

test('the server runs PostgreSQL 14 or newer @regression', async () => {
  const { server_version_num } = await db.one<{ server_version_num: string }>(
    'SHOW server_version_num',
  );

  assert.ok(Number(server_version_num) >= 140000, `version ${server_version_num}`);
});
