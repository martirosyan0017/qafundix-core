import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';
import { EnvironmentManager } from '../../core/index.js';
import { defaultReporters } from '../shared/playwright-fixtures.js';

export interface ApiConfigOptions {
  /** Where environment variables are read from. Defaults to `process.env` plus `.env`. */
  env?: EnvironmentManager;
  /** Used when `API_BASE_URL` is not set. Without either, `API_BASE_URL` is required. */
  defaultBaseUrl?: string;
}

/**
 * Playwright Test configuration for API tests (no browser), driven by environment variables:
 *
 * - `API_BASE_URL`: API under test
 * - `WORKERS`: parallel workers (Playwright's default when unset)
 * - `RETRIES`: retries per failed test (2 on CI, 0 locally)
 *
 * Writes a list report to the console, an HTML report to `playwright-report/`, JUnit XML and the
 * QAFundix dashboard (`reports/qafundix/latest/index.html`).
 */
export function defineApiConfig(
  overrides: PlaywrightTestConfig = {},
  options: ApiConfigOptions = {},
): PlaywrightTestConfig {
  const env = options.env ?? new EnvironmentManager();
  const ci = env.getBoolean('CI', false);
  // getUrl validates the value; require() explains what is missing when there is no default.
  const baseURL =
    env.getUrl('API_BASE_URL') ?? new URL(options.defaultBaseUrl ?? env.require('API_BASE_URL'));
  const workers = env.getNumber('WORKERS', undefined, { integer: true, min: 1 });

  return defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: ci,
    retries: env.getNumber('RETRIES', ci ? 2 : 0, { integer: true, min: 0 }),
    ...(workers === undefined ? {} : { workers }),
    reporter: defaultReporters(ci, 'api'),
    ...overrides,
    use: {
      baseURL: baseURL.toString(),
      extraHTTPHeaders: { Accept: 'application/json' },
      ...overrides.use,
    },
  });
}
