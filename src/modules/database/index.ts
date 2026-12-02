/**
 * qafundix/database: PostgreSQL testing with a safety guard against non-test databases.
 * Needs `pg` installed in your project (the Database starter project includes it).
 */
export {
  assertSafeTestDatabase,
  describeConnection,
  type ConnectionSummary,
  type DatabaseSafetyOptions,
} from './safety.js';
export {
  createTestDatabase,
  TestDatabase,
  type DatabaseSession,
  type PoolLike,
  type QueryParams,
  type TestDatabaseOptions,
} from './test-database.js';
export {
  expectColumns,
  expectMigrationsApplied,
  expectRowCount,
  expectTableExists,
  quoteIdentifier,
  seed,
  type MigrationTableOptions,
  type RowFilter,
} from './assertions.js';
