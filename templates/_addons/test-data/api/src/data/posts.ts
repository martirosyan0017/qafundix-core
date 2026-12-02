import { faker } from '@faker-js/faker';
import type { NewPost } from '../schemas/post.schema.js';

const seed = Number(process.env.FAKER_SEED);
if (Number.isInteger(seed)) faker.seed(seed); // set FAKER_SEED in .env to repeat a failing run

/**
 * Builds a valid post with realistic random content. Each call returns new values, so parallel
 * tests never collide. Pass only the fields a test cares about.
 */
export function newPost(overrides: Partial<NewPost> = {}): NewPost {
  return {
    userId: faker.number.int({ min: 1, max: 10 }),
    title: faker.lorem.sentence({ min: 3, max: 8 }),
    body: faker.lorem.paragraph(),
    ...overrides,
  };
}
