import { test as base } from 'qafundix/api';
import { PostsClient } from './clients/posts.client.js';

interface Clients {
  posts: PostsClient;
}

/**
 * Tests import `test` and `expect` from here. `api` is QAFundix's client for API_BASE_URL;
 * it sends `Authorization: Bearer $API_TOKEN` when API_TOKEN is set. For other login schemes:
 *
 *   import { ApiClient, apiKeyAuth, basicAuth } from 'qafundix/api';
 *   new ApiClient(request, { auth: apiKeyAuth('X-API-Key', env.require('API_KEY')) });
 *   new ApiClient(request, { auth: basicAuth(env.require('API_USER'), env.require('API_PASSWORD')) });
 */
export const test = base.extend<Clients>({
  posts: async ({ api }, use) => {
    await use(new PostsClient(api));
  },
});

export { expect } from 'qafundix/api';
