import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { EnvironmentManager, isFrameworkError, Logger } from '../../src/index.js';
import {
  assertSafeTestDatabase,
  createTestDatabase,
  describeConnection,
  type PoolLike,
} from '../../src/modules/database/index.js';

const SAFE_URL = 'postgres://qa:s3cret-pass@db.local:6543/shop_test';
const testEnv = (extra: Record<string, string> = {}) =>
  new EnvironmentManager({ NODE_ENV: 'test', ...extra });

function thrown(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error('expected an error');
}

/** Records every statement and answers from `answers` (or one row {ok: 1}). */
function fakePool(answers: Record<string, unknown[]> = {}, failOn?: string) {
  const statements: { sql: string; params: unknown[] | undefined; via: 'pool' | 'client' }[] = [];
  let released = 0;
  let ended = false;
  const run = (via: 'pool' | 'client') => async (sql: string, params?: unknown[]) => {
    statements.push({ sql, params, via });
    if (failOn && sql.includes(failOn)) throw new Error(`failed: ${failOn}`);
    const rows = answers[sql] ?? [{ ok: 1 }];
    return { rows, rowCount: rows.length };
  };
  const pool = {
    query: run('pool'),
    connect: async () => ({ query: run('client'), release: () => void (released += 1) }),
    end: async () => void (ended = true),
  } as unknown as PoolLike;
  return { pool, statements, released: () => released, ended: () => ended };
}

describe('describeConnection', () => {
  it('returns host, port, database and user but never the password', () => {
    const summary = describeConnection(SAFE_URL);

    expect(summary).toEqual({ host: 'db.local', port: 6543, database: 'shop_test', user: 'qa' });
    expect(JSON.stringify(summary)).not.toContain('s3cret');
  });

  it('applies PostgreSQL defaults and decodes names', () => {
    expect(describeConnection('postgresql://u%40x@localhost/my%20qa')).toEqual({
      host: 'localhost',
      port: 5432,
      database: 'my qa',
      user: 'u@x',
    });
  });

  it.each([
    ['not a url', 'not a valid URL'],
    ['mysql://u:p@h/db_test', 'must start with postgres://'],
    ['postgres://u:p@h/', 'must include a database name'],
  ])('rejects %s', (url, message) => {
    const error = thrown(() => describeConnection(url));
    expect(isFrameworkError(error, 'DATABASE_UNSAFE_TARGET')).toBe(true);
    expect((error as Error).message).toContain(message);
  });
});

describe('assertSafeTestDatabase', () => {
  it.each(['shop_test', 'qa_orders', 'app-ci', 'e2e', 'local_dev', 'TESTS', 'billing_sandbox'])(
    'accepts the test database name %s',
    (name) => {
      expect(assertSafeTestDatabase(`postgres://u:p@h/${name}`, { env: testEnv() }).database).toBe(
        name,
      );
    },
  );

  it.each(['shop', 'production', 'contest', 'latest_orders', 'qamain'])(
    'refuses the database name %s',
    (name) => {
      const error = thrown(() =>
        assertSafeTestDatabase(`postgres://u:p@h/${name}`, { env: testEnv() }),
      );
      expect(isFrameworkError(error, 'DATABASE_UNSAFE_TARGET')).toBe(true);
      expect((error as Error).message).toContain(`QAFUNDIX_DB_ALLOW=${name}`);
    },
  );

  it('refuses production even for a test-looking name, without leaking the password', () => {
    const error = thrown(() =>
      assertSafeTestDatabase(SAFE_URL, { env: testEnv({ NODE_ENV: 'production' }) }),
    );

    expect(isFrameworkError(error, 'DATABASE_UNSAFE_TARGET')).toBe(true);
    expect((error as Error).message).toContain('NODE_ENV=production');
    expect(JSON.stringify(error)).not.toContain('s3cret');
    expect((error as Error).message).not.toContain('s3cret');
  });

  it('allows names listed in options or QAFUNDIX_DB_ALLOW', () => {
    const url = 'postgres://u:p@h/shared_copy';
    expect(() =>
      assertSafeTestDatabase(url, { env: testEnv(), allowedDatabases: ['shared_copy'] }),
    ).not.toThrow();
    expect(() =>
      assertSafeTestDatabase(url, { env: testEnv({ QAFUNDIX_DB_ALLOW: 'other, shared_copy ' }) }),
    ).not.toThrow();
  });

  it('still refuses production for an allowed name', () => {
    const error = thrown(() =>
      assertSafeTestDatabase('postgres://u:p@h/shared_copy', {
        env: testEnv({ NODE_ENV: 'production', QAFUNDIX_DB_ALLOW: 'shared_copy' }),
      }),
    );
    expect(isFrameworkError(error, 'DATABASE_UNSAFE_TARGET')).toBe(true);
  });
});

describe('TestDatabase', () => {
  it('reads DATABASE_URL and runs the safety check before creating a pool', () => {
    const error = thrown(() =>
      createTestDatabase({ env: testEnv({ DATABASE_URL: 'postgres://u:p@h/live' }) }),
    );
    expect(isFrameworkError(error, 'DATABASE_UNSAFE_TARGET')).toBe(true);

    const missing = thrown(() => createTestDatabase({ env: testEnv() }));
    expect(isFrameworkError(missing, 'MISSING_ENVIRONMENT_VARIABLE')).toBe(true);
  });

  it('creates a real pg pool lazily without connecting', async () => {
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv() });
    expect(db.target.database).toBe('shop_test');
    await db.close();
  });

  it('query, one and maybeOne pass parameters and check row counts', async () => {
    const fake = fakePool({
      'SELECT many': [{ id: 1 }, { id: 2 }],
      'SELECT none': [],
      'SELECT single': [{ id: 7 }],
    });
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv(), pool: fake.pool });

    expect(await db.query('SELECT many', [1])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(fake.statements[0]).toEqual({ sql: 'SELECT many', params: [1], via: 'pool' });
    expect(await db.one('SELECT single')).toEqual({ id: 7 });
    expect(await db.maybeOne('SELECT none')).toBeUndefined();
    expect(await db.maybeOne('SELECT single')).toEqual({ id: 7 });
    await expect(db.one('SELECT many')).rejects.toThrow('exactly one row, got 2');
    await expect(db.one('SELECT none')).rejects.toThrow('exactly one row, got 0');
    await expect(db.maybeOne('SELECT many')).rejects.toThrow('at most one row, got 2');
  });

  it('rollbackAfter always rolls back and releases the connection', async () => {
    const fake = fakePool();
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv(), pool: fake.pool });

    const result = await db.rollbackAfter(async (session) => {
      await session.query('INSERT INTO t VALUES ($1)', [1]);
      return 'done';
    });

    expect(result).toBe('done');
    expect(fake.statements.map((s) => s.sql)).toEqual([
      'BEGIN',
      'INSERT INTO t VALUES ($1)',
      'ROLLBACK',
    ]);
    expect(fake.statements.every((s) => s.via === 'client')).toBe(true);
    expect(fake.released()).toBe(1);
  });

  it('transaction commits on success and rolls back on failure', async () => {
    const fake = fakePool();
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv(), pool: fake.pool });

    await db.transaction((session) => session.query('UPDATE a'));
    await expect(
      db.transaction(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(fake.statements.map((s) => s.sql)).toEqual([
      'BEGIN',
      'UPDATE a',
      'COMMIT',
      'BEGIN',
      'ROLLBACK',
    ]);
    expect(fake.released()).toBe(2);
  });

  it('reports the original error even when ROLLBACK fails', async () => {
    const fake = fakePool({}, 'ROLLBACK');
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv(), pool: fake.pool });

    await expect(
      db.rollbackAfter(async () => {
        throw new Error('original');
      }),
    ).rejects.toThrow('original');
    expect(fake.released()).toBe(1);
  });

  it('waitUntilReady retries until the server answers', async () => {
    let calls = 0;
    const pool = {
      query: async () => {
        calls += 1;
        if (calls < 3) throw new Error('ECONNREFUSED');
        return { rows: [], rowCount: 0 };
      },
      connect: async () => {
        throw new Error('unused');
      },
      end: async () => undefined,
    } as unknown as PoolLike;
    const db = createTestDatabase({ connectionString: SAFE_URL, env: testEnv(), pool });

    await db.waitUntilReady(5_000);
    expect(calls).toBe(3);
  }, 10_000);

  it('logs SQL and row counts but never parameters', async () => {
    const lines: string[] = [];
    const destination = new Writable({
      write(chunk: Buffer, _e, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const fake = fakePool();
    const db = createTestDatabase({
      connectionString: SAFE_URL,
      env: testEnv(),
      pool: fake.pool,
      logger: new Logger({ level: 'debug', destination }),
    });

    await db.query('SELECT * FROM users WHERE password = $1', ['hunter2-secret']);
    await db.close();

    expect(lines.join('')).toContain('SELECT * FROM users WHERE password = $1');
    expect(lines.join('')).not.toContain('hunter2-secret');
    expect(fake.ended()).toBe(true);
  });
});
