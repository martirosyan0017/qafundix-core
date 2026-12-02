import { ERROR_CODES, FrameworkError } from '../../core/index.js';
import type { DatabaseSession, QueryParams } from './test-database.js';

// Table and column names cannot be SQL parameters, so they are checked and quoted instead.
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_$]*$/;

/**
 * Quotes `table` or `schema.table` for use in SQL. Only plain names are accepted
 * (letters, digits, `_`, `$`), so a name can never inject SQL.
 */
export function quoteIdentifier(name: string): string {
  const parts = name.split('.');
  if (parts.length > 2 || parts.some((part) => !IDENTIFIER.test(part)))
    throw new TypeError(`"${name}" is not a plain table or column name`);
  return parts.map((part) => `"${part}"`).join('.');
}

function splitTable(table: string): { schema: string; name: string } {
  quoteIdentifier(table);
  const [first, second] = table.split('.');
  return second ? { schema: first as string, name: second } : { schema: 'public', name: table };
}

function failed(message: string, metadata: Record<string, unknown>): FrameworkError {
  return new FrameworkError(message, { code: ERROR_CODES.DATABASE_ASSERTION_FAILED, metadata });
}

/**
 * Inserts test rows and returns them as stored (with generated ids and defaults). Use it inside
 * `db.rollbackAfter` so the rows disappear after the test. Every row needs the same columns.
 */
export async function seed<R = Record<string, unknown>>(
  session: DatabaseSession,
  table: string,
  rows: readonly Record<string, unknown>[],
): Promise<R[]> {
  if (rows.length === 0) return [];
  const columns = Object.keys(rows[0] as Record<string, unknown>);
  if (columns.length === 0) throw new TypeError('seed rows need at least one column');
  for (const row of rows) {
    const keys = Object.keys(row);
    if (keys.length !== columns.length || keys.some((key) => !columns.includes(key)))
      throw new TypeError(`Every seed row needs exactly the columns: ${columns.join(', ')}`);
  }
  const params: unknown[] = [];
  const values = rows.map(
    (row) =>
      `(${columns
        .map((column) => {
          params.push(row[column]);
          return `$${params.length}`;
        })
        .join(', ')})`,
  );
  return session.query<R>(
    `INSERT INTO ${quoteIdentifier(table)} (${columns.map(quoteIdentifier).join(', ')}) ` +
      `VALUES ${values.join(', ')} RETURNING *`,
    params,
  );
}

export interface RowFilter {
  /** SQL condition with placeholders, e.g. `status = $1 AND total_cents > $2`. */
  where: string;
  params?: QueryParams;
}

/** Fails unless `table` (optionally filtered) has exactly `expected` rows. */
export async function expectRowCount(
  session: DatabaseSession,
  table: string,
  expected: number,
  filter?: RowFilter,
): Promise<void> {
  const where = filter ? ` WHERE ${filter.where}` : '';
  const { count } = await session.one<{ count: string | number }>(
    `SELECT count(*) AS count FROM ${quoteIdentifier(table)}${where}`,
    filter?.params,
  );
  const actual = Number(count);
  if (actual !== expected)
    throw failed(`Expected ${expected} row(s) in ${table}${where}, found ${actual}`, {
      table,
      expected,
      actual,
    });
}

/** Fails unless `table` (or `schema.table`) exists. */
export async function expectTableExists(session: DatabaseSession, table: string): Promise<void> {
  const { schema, name } = splitTable(table);
  const row = await session.maybeOne(
    'SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2',
    [schema, name],
  );
  if (!row) throw failed(`Table ${schema}.${name} does not exist`, { table: `${schema}.${name}` });
}

/**
 * Fails unless `table` has the given columns. Pass names, or names with PostgreSQL data types
 * as `information_schema` reports them: `{ id: 'integer', email: 'text' }`.
 */
export async function expectColumns(
  session: DatabaseSession,
  table: string,
  columns: readonly string[] | Readonly<Record<string, string>>,
): Promise<void> {
  const { schema, name } = splitTable(table);
  const rows = await session.query<{ column_name: string; data_type: string }>(
    'SELECT column_name, data_type FROM information_schema.columns ' +
      'WHERE table_schema = $1 AND table_name = $2',
    [schema, name],
  );
  const actual = new Map(rows.map((row) => [row.column_name, row.data_type]));
  const expected: [string, string | undefined][] = Array.isArray(columns)
    ? (columns as readonly string[]).map((column) => [column, undefined])
    : Object.entries(columns);
  const problems = expected.flatMap(([column, type]) => {
    if (!actual.has(column)) return [`missing column ${column}`];
    if (type && actual.get(column) !== type)
      return [`column ${column} is ${actual.get(column)}, expected ${type}`];
    return [];
  });
  if (problems.length)
    throw failed(`Table ${schema}.${name}: ${problems.join('; ')}`, {
      table: `${schema}.${name}`,
      problems,
    });
}

export interface MigrationTableOptions {
  /** Defaults to `schema_migrations`. */
  table?: string;
  /** Defaults to `version`. */
  column?: string;
}

/**
 * Fails unless every version in `versions` is recorded in your migration tool's history table,
 * for example to check a test database is up to date before the suite runs.
 */
export async function expectMigrationsApplied(
  session: DatabaseSession,
  versions: readonly string[],
  options: MigrationTableOptions = {},
): Promise<void> {
  const table = options.table ?? 'schema_migrations';
  const column = options.column ?? 'version';
  const rows = await session.query<{ version: string }>(
    `SELECT ${quoteIdentifier(column)}::text AS version FROM ${quoteIdentifier(table)} ` +
      `WHERE ${quoteIdentifier(column)}::text = ANY($1)`,
    [versions],
  );
  const applied = new Set(rows.map((row) => row.version));
  const missing = versions.filter((version) => !applied.has(version));
  if (missing.length)
    throw failed(`Migrations not applied: ${missing.join(', ')}`, { table, missing });
}
