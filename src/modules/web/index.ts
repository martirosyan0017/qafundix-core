/**
 * qafundix/web: Playwright Test helpers for browser automation.
 * Needs `@playwright/test` installed in your project (the Web starter project includes it).
 */
export { AUTH_STATE_FILE, defineWebConfig, type WebConfigOptions } from './config.js';
export { test, expect, type QafundixFixtures, type QafundixWorkerFixtures } from './fixtures.js';
export { BasePage } from './base-page.js';
export { BaseComponent } from './base-component.js';
