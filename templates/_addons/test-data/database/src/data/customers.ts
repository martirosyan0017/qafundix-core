import { faker } from '@faker-js/faker';
import type { DatabaseSession } from 'qafundix/database';

const seed = Number(process.env.FAKER_SEED);
if (Number.isInteger(seed)) faker.seed(seed); // set FAKER_SEED in .env to repeat a failing run

export interface Customer {
  id: number;
  email: string;
  name: string;
}

/**
 * Inserts a customer with realistic random data. Unique emails keep parallel tests apart.
 * Values are passed as parameters, never in SQL text.
 */
export async function insertCustomer(
  session: DatabaseSession,
  overrides: Partial<Omit<Customer, 'id'>> = {},
): Promise<Customer> {
  const email =
    overrides.email ??
    faker.internet.email({ provider: 'example.test', lastName: faker.string.uuid() }).toLowerCase();
  const name = overrides.name ?? faker.person.fullName();
  return session.one<Customer>(
    'INSERT INTO customers (email, name) VALUES ($1, $2) RETURNING id, email, name',
    [email, name],
  );
}
