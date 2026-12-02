import type { DatabaseSession } from 'qafundix/database';

/**
 * Creates the tables the examples need as TEMPORARY tables: they exist only inside the current
 * transaction's connection and disappear when it ends. In a real project, run your
 * application's migrations against the test database instead.
 */
export async function createExampleSchema(session: DatabaseSession): Promise<void> {
  await session.query(`
    CREATE TEMPORARY TABLE customers (
      id         serial PRIMARY KEY,
      email      text NOT NULL UNIQUE,
      name       text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    ) ON COMMIT DROP
  `);
  await session.query(`
    CREATE TEMPORARY TABLE orders (
      id          serial PRIMARY KEY,
      customer_id integer NOT NULL REFERENCES customers (id),
      total_cents integer NOT NULL CHECK (total_cents >= 0)
    ) ON COMMIT DROP
  `);
}
