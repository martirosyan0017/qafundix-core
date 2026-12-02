import { createBaseTest } from '../shared/playwright-fixtures.js';

export type { QafundixFixtures, QafundixWorkerFixtures } from '../shared/playwright-fixtures.js';

/**
 * Playwright's `test` with the `env` and `logger` fixtures. Extend it with your own page
 * objects: `export const test = qafundixTest.extend<{ homePage: HomePage }>({ … })`.
 */
export const test = createBaseTest('qafundix-web');

export { expect } from '@playwright/test';
