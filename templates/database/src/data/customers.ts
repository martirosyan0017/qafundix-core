import { randomUUID } from 'node:crypto';
import type { DatabaseSession } from 'qafundix/database';

export interface Customer {
  id: number;
  email: string;
  name: string;
}

/** Inserts a customer with unique test data. Values are passed as parameters, never in SQL text. */
export async function insertCustomer(
  session: DatabaseSession,
  overrides: Partial<Omit<Customer, 'id'>> = {},
): Promise<Customer> {
  const email = overrides.email ?? `qa-${randomUUID()}@example.test`;
  const name = overrides.name ?? 'Test Customer';
  return session.one<Customer>(
    'INSERT INTO customers (email, name) VALUES ($1, $2) RETURNING id, email, name',
    [email, name],
  );
}
