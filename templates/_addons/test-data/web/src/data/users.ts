import { faker } from '@faker-js/faker';

export interface User {
  name: string;
  email: string;
}

/**
 * Builds a realistic user. Each call returns new values, so parallel tests never collide.
 * Pass only the fields a test cares about. Set FAKER_SEED in .env to repeat a failing run.
 */
export function newUser(overrides: Partial<User> = {}): User {
  return {
    name: faker.person.fullName(),
    email: faker.internet.email({ provider: 'example.test' }).toLowerCase(),
    ...overrides,
  };
}

const seed = Number(process.env.FAKER_SEED);
if (Number.isInteger(seed)) faker.seed(seed);
