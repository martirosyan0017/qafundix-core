import { expect, test } from '../src/fixtures.js';

test.describe('Posts API: reading', { tag: ['@feature:posts'] }, () => {
  test(
    'returns a post that matches the schema',
    { tag: ['@smoke', '@regression'] },
    async ({ posts }) => {
      const post = await posts.get(1);

      expect(post.id).toBe(1);
    },
  );

  test('filters posts by user', { tag: '@regression' }, async ({ posts }) => {
    const list = await posts.list(1);

    expect(list.length).toBeGreaterThan(0);
    expect(list.every((post) => post.userId === 1)).toBe(true);
  });

  test('answers 404 for a post that does not exist', { tag: '@regression' }, async ({ posts }) => {
    const { status } = await posts.getRaw(999_999);

    expect(status).toBe(404);
  });
});
