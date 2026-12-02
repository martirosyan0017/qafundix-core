import { createLogger } from 'qafundix';
import { createTestDatabase } from 'qafundix/database';

export const logger = createLogger('db-tests');

/**
 * One shared pool for all tests in a file. Creating it checks DATABASE_URL first: QAFundix
 * refuses NODE_ENV=production and databases whose name does not look like a test database.
 */
export const db = createTestDatabase({ logger });
