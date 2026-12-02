import { faker } from '@faker-js/faker';

const seed = Number(process.env.FAKER_SEED);
if (Number.isInteger(seed)) faker.seed(seed); // set FAKER_SEED in .env to repeat a failing run

export interface User {
  name: string;
  email: string;
  phone: string;
}

/**
 * Builds a realistic user for sign-up or profile screens. Each call returns new values, so
 * tests on several devices at once never collide. Pass only the fields a test cares about:
 * `await signUpScreen.register(newUser({ email: 'qa+1@example.test' }))`.
 */
export function newUser(overrides: Partial<User> = {}): User {
  return {
    name: faker.person.fullName(),
    email: faker.internet.email({ provider: 'example.test' }).toLowerCase(),
    phone: faker.phone.number({ style: 'international' }),
    ...overrides,
  };
}
