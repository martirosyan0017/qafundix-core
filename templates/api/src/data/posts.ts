import type { NewPost } from '../schemas/post.schema.js';

/** Builds a valid post; pass only the fields a test cares about. */
export function newPost(overrides: Partial<NewPost> = {}): NewPost {
  return {
    userId: 1,
    title: `QAFundix post ${Date.now()}`,
    body: 'Created by an automated test.',
    ...overrides,
  };
}
