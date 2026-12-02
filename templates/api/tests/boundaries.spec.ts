import { boundaryValues } from 'qafundix';
import { expect, test } from '../src/fixtures.js';

// Boundary Value Analysis with real limits of the example API: posts have ids 1–100, and only
// users 1–10 have posts. Replace the limits with the ones from your API's specification.
test.describe('Posts API: boundaries', { tag: ['@feature:posts'] }, () => {
  for (const { value, valid, label } of boundaryValues({ min: 1, max: 100 })) {
    test(`post id ${label}`, { tag: '@regression' }, async ({ posts }) => {
      const { status } = await posts.getRaw(value);

      expect(status).toBe(valid ? 200 : 404);
    });
  }

  for (const { value, valid, label } of boundaryValues({ min: 1, max: 10 })) {
    test(`posts of user ${label}`, { tag: '@regression' }, async ({ posts }) => {
      const list = await posts.list(value);

      if (valid) expect(list.length).toBeGreaterThan(0);
      else expect(list).toEqual([]);
    });
  }
});
