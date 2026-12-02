import { newPost } from '../src/data/posts.js';
import { expect, test } from '../src/fixtures.js';

// A chained workflow: each step uses the result of the previous one (correlation).
// JSONPlaceholder answers like a real API but does not store anything, so the created post
// gets id 101 and the update/delete calls use an existing id. Against a real API, use the id
// you created and delete it in afterEach so no test data is left behind.
test.describe('Posts API: writing', { tag: ['@feature:posts'] }, () => {
  // Ids this test still has to clean up. A failing test leaves its ids here for afterEach.
  const leftovers: number[] = [];

  test.afterEach(async ({ posts }) => {
    for (const id of leftovers.splice(0)) await posts.remove(id);
  });

  test(
    'creates, updates and deletes a post',
    { tag: ['@smoke', '@regression'] },
    async ({ posts, logger }) => {
      const input = newPost({ title: 'Hello from QAFundix' });

      const { body: post, durationMs } = await posts.create(input);
      logger.info('Post created', { id: post.id, durationMs });
      expect(post).toMatchObject(input);

      const id = 1; // with a real API: post.id
      leftovers.push(id);
      const { body: updated } = await posts.update(id, { ...input, title: 'Updated' });
      expect(updated).toMatchObject({ id, title: 'Updated' });

      const { status } = await posts.remove(id);
      expect(status).toBe(200);
      leftovers.splice(leftovers.indexOf(id), 1);
    },
  );
});
