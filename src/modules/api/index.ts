/**
 * qafundix/api: HTTP API testing on top of Playwright's request API.
 * Needs `@playwright/test` installed in your project (the API starter project includes it).
 * No browser is downloaded or started.
 */
export { defineApiConfig, type ApiConfigOptions } from './config.js';
export {
  ApiClient,
  type ApiClientOptions,
  type ApiRequestOptions,
  type ApiResult,
  type HttpMethod,
  type MultipartFile,
} from './client.js';
export { apiKeyAuth, basicAuth, bearerAuth, type AuthProvider } from './auth.js';
export { test, expect, type ApiFixtures } from './fixtures.js';
export type { QafundixFixtures, QafundixWorkerFixtures } from '../shared/playwright-fixtures.js';
