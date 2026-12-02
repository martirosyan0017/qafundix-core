import pg from 'pg';
import { EnvironmentManager, retry, type Logger } from '../../core/index.js';
import { assertSafeTestDatabase, type ConnectionSummary } from './safety.js';

export type QueryParams = readonly unknown[];

interface QueryResultLike<R> {
  rows: R[];
  rowCount: number | null;
}

interface ClientLike {
  query<R>(text: string, params?: unknown[]): Promise<QueryResultLike<R>>;
  release(): void;
}

/**
 * The part of `pg.Pool` that `TestDatabase` uses. Lets you pass your own pool, and is the
 * extension point for other engines: an adapter that offers `query`, `connect` and `end` with
 * the same shape works with every `TestDatabase` method.
 */
export interface PoolLike {
  query<R>(text: string, params?: unknown[]): Promise<QueryResultLike<R>>;
  connect(): Promise<ClientLike>;
  end(): Promise<void>;
}

/** Query helpers, available on the database and inside transactions. */
export interface DatabaseSession {
  /** Runs a query. Always pass values as `params` (`$1`, `$2`, …), never in the SQL text. */
  query<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R[]>;
  /** Runs a query that must return exactly one row. */
  one<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R>;
  /** Runs a query that returns zero or one row. */
  maybeOne<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R | undefined>;
}

export interface TestDatabaseOptions {
  /** Defaults to the `DATABASE_URL` environment variable. */
  connectionString?: string;
  env?: EnvironmentManager;
  /** Logs one debug line per query: the SQL, row count and duration. Never the parameters. */
  logger?: Logger;
  /** Database names allowed even though they do not look like test databases. */
  allowedDatabases?: readonly string[];
  /** Maximum connections. Defaults to 5. */
  maxConnections?: number;
  /** Your own pool, for example one with TLS settings. The safety check still runs. */
  pool?: PoolLike;
}

class Session implements DatabaseSession {
  constructor(
    private readonly runner: Pick<PoolLike, 'query'>,
    private readonly logger: Logger | undefined,
  ) {}

  async query<R>(sql: string, params: QueryParams = []): Promise<R[]> {
    const started = performance.now();
    const result = await this.runner.query<R>(sql, [...params]);
    this.logger?.debug('SQL query', {
      sql: sql.replace(/\s+/g, ' ').trim().slice(0, 200),
      rows: result.rowCount ?? result.rows.length,
      durationMs: Math.round(performance.now() - started),
    });
    return result.rows;
  }

  async one<R>(sql: string, params?: QueryParams): Promise<R> {
    const rows = await this.query<R>(sql, params);
    if (rows.length !== 1) throw new Error(`Expected exactly one row, got ${rows.length}`);
    return rows[0] as R;
  }

  async maybeOne<R>(sql: string, params?: QueryParams): Promise<R | undefined> {
    const rows = await this.query<R>(sql, params);
    if (rows.length > 1) throw new Error(`Expected at most one row, got ${rows.length}`);
    return rows[0];
  }
}

/**
 * A PostgreSQL connection pool for tests, guarded by `assertSafeTestDatabase`.
 *
 * Keep tests independent with `rollbackAfter`: everything inside it, including created tables
 * and inserted rows, is rolled back when it finishes, so there is nothing to clean up.
 */
export class TestDatabase implements DatabaseSession {
  /** Where the pool connects. Safe to log: it has no password. */
  readonly target: ConnectionSummary;
  readonly #pool: PoolLike;
  readonly #session: Session;
  readonly #logger: Logger | undefined;

  constructor(options: TestDatabaseOptions = {}) {
    const env = options.env ?? new EnvironmentManager();
    const connectionString = options.connectionString ?? env.require('DATABASE_URL');
    this.target = assertSafeTestDatabase(connectionString, {
      env,
      ...(options.allowedDatabases ? { allowedDatabases: options.allowedDatabases } : {}),
    });
    this.#logger = options.logger;
    this.#pool =
      options.pool ??
      (new pg.Pool({ connectionString, max: options.maxConnections ?? 5 }) as unknown as PoolLike);
    this.#session = new Session(this.#pool, this.#logger);
  }

  query<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R[]> {
    return this.#session.query<R>(sql, params);
  }

  one<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R> {
    return this.#session.one<R>(sql, params);
  }

  maybeOne<R = Record<string, unknown>>(sql: string, params?: QueryParams): Promise<R | undefined> {
    return this.#session.maybeOne<R>(sql, params);
  }

  /** Waits until the server accepts queries, for example while a CI container starts. */
  async waitUntilReady(timeoutMs = 30_000): Promise<void> {
    await retry(() => this.#pool.query('SELECT 1'), {
      attempts: Number.MAX_SAFE_INTEGER,
      delayMs: 500,
      backoff: 'exponential',
      maxDelayMs: 4_000,
      timeoutMs,
      onRetry: ({ attempt }) =>
        this.#logger?.warn('Database not ready, retrying', { attempt, ...this.target }),
    });
  }

  /** Runs `work` in a transaction and commits it. Rolls back if `work` throws. */
  transaction<T>(work: (session: DatabaseSession) => Promise<T>): Promise<T> {
    return this.#inTransaction(work, 'COMMIT');
  }

  /**
   * Runs `work` in a transaction and always rolls it back, even when it succeeds.
   * Use it for tests that write data: the database is left exactly as it was.
   */
  rollbackAfter<T>(work: (session: DatabaseSession) => Promise<T>): Promise<T> {
    return this.#inTransaction(work, 'ROLLBACK');
  }

  /** Closes every connection. Call it once, after the last test. */
  close(): Promise<void> {
    return this.#pool.end();
  }

  async #inTransaction<T>(
    work: (session: DatabaseSession) => Promise<T>,
    finish: 'COMMIT' | 'ROLLBACK',
  ): Promise<T> {
    const client = await this.#pool.connect();
    try {
      await client.query('BEGIN');
      let result: T;
      try {
        result = await work(new Session(client, this.#logger));
      } catch (error) {
        // Report the original failure even if the connection is already broken.
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      }
      await client.query(finish);
      return result;
    } finally {
      client.release();
    }
  }
}

/** Creates a `TestDatabase` from `DATABASE_URL` (or `options.connectionString`). */
export function createTestDatabase(options: TestDatabaseOptions = {}): TestDatabase {
  return new TestDatabase(options);
}
