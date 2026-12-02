import { createBaseTest, type QafundixFixtures } from '../shared/playwright-fixtures.js';
import { bearerAuth } from './auth.js';
import { ApiClient } from './client.js';

/** Fixtures added by QAFundix on top of Playwright's own (`request`, …). */
export interface ApiFixtures extends QafundixFixtures {
  /** Client for `API_BASE_URL`. Sends `Authorization: Bearer $API_TOKEN` when `API_TOKEN` is set. */
  api: ApiClient;
}

/** Playwright's `test` with the `env`, `logger` and `api` fixtures. */
export const test = createBaseTest('qafundix-api').extend<Pick<ApiFixtures, 'api'>>({
  api: async ({ request, env, logger }, use) => {
    const token = env.get('API_TOKEN')?.trim();
    await use(new ApiClient(request, { logger, ...(token ? { auth: bearerAuth(token) } : {}) }));
  },
});

export { expect } from '@playwright/test';
