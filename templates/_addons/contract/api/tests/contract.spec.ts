import { contractViolations } from '../src/contracts/validate.js';
import { expect, test } from '../src/fixtures.js';

const POST_SCHEMA = './post.schema.json';

test.describe('Posts API: contract', { tag: ['@feature:posts', '@contract'] }, () => {
  test(
    'GET /posts/1 follows the published schema',
    { tag: ['@smoke', '@regression'] },
    async ({ api }) => {
      const { body } = await api.get('/posts/1');

      expect(contractViolations(POST_SCHEMA, body)).toEqual([]);
    },
  );

  test('every post in GET /posts follows the schema', { tag: '@regression' }, async ({ api }) => {
    const { body } = await api.get<unknown[]>('/posts');

    const violations = body.flatMap((post, index) =>
      contractViolations(POST_SCHEMA, post).map((problem) => `[${index}]${problem}`),
    );
    expect(violations).toEqual([]);
  });

  test('the schema itself rejects a broken response', { tag: '@regression' }, async () => {
    expect(contractViolations(POST_SCHEMA, { id: 'one', title: '' })).not.toEqual([]);
  });
});
