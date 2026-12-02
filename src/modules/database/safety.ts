import { ERROR_CODES, EnvironmentManager, FrameworkError } from '../../core/index.js';

/** Connection details that are safe to log: never the password. */
export interface ConnectionSummary {
  host: string;
  port: number;
  database: string;
  user: string;
}

export interface DatabaseSafetyOptions {
  /** Where `NODE_ENV` and `QAFUNDIX_DB_ALLOW` are read from. */
  env?: EnvironmentManager;
  /** Database names allowed even though they do not look like test databases. */
  allowedDatabases?: readonly string[];
}

// A name counts as a test database when one of its words is one of these, e.g. `shop_test`,
// `qa-orders`, `app_ci`, `e2e`, `local_dev`.
const TEST_NAME = /(^|[_-])(test|tests|testing|qa|ci|e2e|dev|local|sandbox)($|[_-])/i;

/** Parses a `postgres://` or `postgresql://` URL. The password is never returned. */
export function describeConnection(connectionString: string): ConnectionSummary {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw unsafe('DATABASE_URL is not a valid URL (expected postgres://user:pass@host:5432/db)');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:')
    throw unsafe('DATABASE_URL must start with postgres:// or postgresql://');
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database) throw unsafe('DATABASE_URL must include a database name');
  return {
    host: url.hostname || 'localhost',
    port: url.port ? Number(url.port) : 5432,
    database,
    user: decodeURIComponent(url.username),
  };
}

/**
 * Throws unless the connection clearly points at a test database:
 *
 * 1. `NODE_ENV` must not be `production`.
 * 2. The database name must look like a test database (`*_test`, `qa_*`, `*_ci`, `e2e`, …)
 *    or be listed in `allowedDatabases` or `QAFUNDIX_DB_ALLOW` (comma-separated).
 *
 * This stops a copied production URL from being used by tests that write or delete data.
 */
export function assertSafeTestDatabase(
  connectionString: string,
  options: DatabaseSafetyOptions = {},
): ConnectionSummary {
  const env = options.env ?? new EnvironmentManager();
  const target = describeConnection(connectionString);
  if (env.name === 'production') {
    throw unsafe('Database tests refuse to run with NODE_ENV=production', target);
  }
  const allowed = [
    ...(options.allowedDatabases ?? []),
    ...(env.get('QAFUNDIX_DB_ALLOW') ?? '').split(','),
  ]
    .map((name) => name.trim())
    .filter(Boolean);
  if (!TEST_NAME.test(target.database) && !allowed.includes(target.database)) {
    throw unsafe(
      `Database "${target.database}" does not look like a test database. Use a name such as ` +
        `"${target.database}_test", or allow it explicitly with QAFUNDIX_DB_ALLOW=${target.database}`,
      target,
    );
  }
  return target;
}

function unsafe(message: string, target?: ConnectionSummary): FrameworkError {
  return new FrameworkError(message, {
    code: ERROR_CODES.DATABASE_UNSAFE_TARGET,
    ...(target ? { metadata: { ...target } } : {}),
  });
}
