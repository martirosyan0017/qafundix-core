import { describe, expect, it } from 'vitest';
import { isFrameworkError } from '../../src/index.js';
import {
  expectColumns,
  expectMigrationsApplied,
  expectRowCount,
  expectTableExists,
  quoteIdentifier,
  seed,
  type DatabaseSession,
} from '../../src/modules/database/index.js';

/** A session that records SQL and answers with `rows`. */
function fakeSession(rows: unknown[] = []) {
  const calls: { sql: string; params: readonly unknown[] | undefined }[] = [];
  const query = async (sql: string, params?: readonly unknown[]) => {
    calls.push({ sql, params });
    return rows;
  };
  const session = {
    query,
    one: async (sql: string, params?: readonly unknown[]) => (await query(sql, params))[0],
    maybeOne: async (sql: string, params?: readonly unknown[]) => (await query(sql, params))[0],
  } as unknown as DatabaseSession;
  return { session, calls };
}

async function failure(promise: Promise<unknown>): Promise<Error & { metadata?: unknown }> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected a failure');
}

describe('quoteIdentifier', () => {
  it('quotes plain table, schema and column names', () => {
    expect(quoteIdentifier('orders')).toBe('"orders"');
    expect(quoteIdentifier('shop.orders')).toBe('"shop"."orders"');
  });

  it.each(['orders; DROP TABLE x', 'a.b.c', '1orders', 'or"ders', ''])('refuses %j', (name) => {
    expect(() => quoteIdentifier(name)).toThrow('is not a plain table or column name');
  });
});

describe('seed', () => {
  it('inserts all rows in one parameterised statement', async () => {
    const { session, calls } = fakeSession([{ id: 1 }, { id: 2 }]);
    const rows = await seed(session, 'shop.customers', [
      { email: 'a@example.test', name: "O'Brien" },
      { email: 'b@example.test', name: 'Ada' },
    ]);

    expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
    expect(calls).toEqual([
      {
        sql: 'INSERT INTO "shop"."customers" ("email", "name") VALUES ($1, $2), ($3, $4) RETURNING *',
        params: ['a@example.test', "O'Brien", 'b@example.test', 'Ada'],
      },
    ]);
  });

  it('does nothing for no rows and rejects uneven or empty rows', async () => {
    const { session, calls } = fakeSession();
    expect(await seed(session, 't', [])).toEqual([]);
    expect(calls).toEqual([]);
    await expect(seed(session, 't', [{}])).rejects.toThrow('at least one column');
    await expect(seed(session, 't', [{ a: 1 }, { b: 2 }])).rejects.toThrow(
      'exactly the columns: a',
    );
    await expect(seed(session, 'bad name', [{ a: 1 }])).rejects.toThrow(TypeError);
  });
});

describe('expectRowCount', () => {
  it('passes on the expected count, with an optional parameterised filter', async () => {
    const { session, calls } = fakeSession([{ count: '2' }]);
    await expectRowCount(session, 'orders', 2, { where: 'status = $1', params: ['paid'] });
    expect(calls[0]).toEqual({
      sql: 'SELECT count(*) AS count FROM "orders" WHERE status = $1',
      params: ['paid'],
    });
  });

  it('reports the difference', async () => {
    const { session } = fakeSession([{ count: 3 }]);
    const error = await failure(expectRowCount(session, 'orders', 1));
    expect(isFrameworkError(error, 'DATABASE_ASSERTION_FAILED')).toBe(true);
    expect(error.message).toBe('Expected 1 row(s) in orders, found 3');
  });
});

describe('expectTableExists', () => {
  it('looks the table up in information_schema, in public by default', async () => {
    const present = fakeSession([{ '?column?': 1 }]);
    await expectTableExists(present.session, 'orders');
    expect(present.calls[0]?.params).toEqual(['public', 'orders']);

    const missing = fakeSession([]);
    const error = await failure(expectTableExists(missing.session, 'audit.events'));
    expect(error.message).toBe('Table audit.events does not exist');
    expect(missing.calls[0]?.params).toEqual(['audit', 'events']);
  });
});

describe('expectColumns', () => {
  const columns = [
    { column_name: 'id', data_type: 'integer' },
    { column_name: 'email', data_type: 'text' },
  ];

  it('checks names, and types when given', async () => {
    await expectColumns(fakeSession(columns).session, 'customers', ['id', 'email']);
    await expectColumns(fakeSession(columns).session, 'customers', {
      id: 'integer',
      email: 'text',
    });
  });

  it('lists every missing column and wrong type', async () => {
    const error = await failure(
      expectColumns(fakeSession(columns).session, 'customers', { id: 'bigint', phone: 'text' }),
    );
    expect(error.message).toBe(
      'Table public.customers: column id is integer, expected bigint; missing column phone',
    );
  });
});

describe('expectMigrationsApplied', () => {
  it('passes when every version is recorded', async () => {
    const { session, calls } = fakeSession([{ version: '001' }, { version: '002' }]);
    await expectMigrationsApplied(session, ['001', '002']);
    expect(calls[0]).toEqual({
      sql: 'SELECT "version"::text AS version FROM "schema_migrations" WHERE "version"::text = ANY($1)',
      params: [['001', '002']],
    });
  });

  it('names the missing versions and supports other history tables', async () => {
    const { session, calls } = fakeSession([{ version: '001' }]);
    const error = await failure(
      expectMigrationsApplied(session, ['001', '002'], {
        table: 'flyway_schema_history',
        column: 'version',
      }),
    );
    expect(error.message).toBe('Migrations not applied: 002');
    expect(calls[0]?.sql).toContain('FROM "flyway_schema_history"');
  });
});
