import type { ApiClient } from 'qafundix/api';
import { postListSchema, postSchema, type NewPost } from '../schemas/post.schema.js';

/**
 * A service object for one API resource: paths, schemas and expected status codes live here,
 * assertions about business rules live in the tests. Every call checks the status (2xx by
 * default) and validates the body against the schema.
 */
export class PostsClient {
  constructor(private readonly api: ApiClient) {}

  async list(userId?: number) {
    const query = userId === undefined ? undefined : { userId };
    // GET never changes data, so it is safe to retry when the server has a hiccup.
    const { body } = await this.api.get('/posts', {
      schema: postListSchema,
      retries: 2,
      ...(query ? { query } : {}),
    });
    return body;
  }

  async get(id: number) {
    const { body } = await this.api.get(`/posts/${id}`, { schema: postSchema, retries: 2 });
    return body;
  }

  /** Writes are never retried: a retry could create the post twice. */
  async create(post: NewPost) {
    return this.api.post('/posts', { json: post, schema: postSchema, expectStatus: 201 });
  }

  async update(id: number, post: NewPost) {
    return this.api.put(`/posts/${id}`, { json: { ...post, id }, schema: postSchema });
  }

  async remove(id: number) {
    return this.api.delete(`/posts/${id}`);
  }

  /** For negative and boundary tests: the raw result, whatever the status. */
  async getRaw(id: number) {
    return this.api.get(`/posts/${id}`, { expectStatus: 'any' });
  }
}
