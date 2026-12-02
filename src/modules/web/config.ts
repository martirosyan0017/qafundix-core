import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';
import { ERROR_CODES, EnvironmentManager, FrameworkError } from '../../core/index.js';
import { defaultReporters } from '../shared/playwright-fixtures.js';

const BROWSER_DEVICES = {
  chromium: 'Desktop Chrome',
  firefox: 'Desktop Firefox',
  webkit: 'Desktop Safari',
} as const;
type BrowserName = keyof typeof BROWSER_DEVICES;
const BROWSER_NAMES = Object.keys(BROWSER_DEVICES) as BrowserName[];

/**
 * Where the login state saved by `tests/auth.setup.ts` lives. The file holds session cookies:
 * keep `playwright/.auth/` in .gitignore (the Web starter project does).
 */
export const AUTH_STATE_FILE = 'playwright/.auth/user.json';

export interface WebConfigOptions {
  /** Where environment variables are read from. Defaults to `process.env` plus `.env`. */
  env?: EnvironmentManager;
  /** Used when `BASE_URL` is not set. Without either, `BASE_URL` is required. */
  defaultBaseUrl?: string;
}

/**
 * Playwright Test configuration with QAFundix defaults, driven by environment variables:
 *
 * - `BASE_URL`: site under test
 * - `BROWSERS`: comma-separated chromium, firefox, webkit (default chromium; `BROWSER` also works)
 * - `HEADLESS`: true (default) or false
 * - `WORKERS`: parallel workers (Playwright's default when unset)
 * - `RETRIES`: retries per failed test (2 on CI, 0 locally)
 * - `USE_AUTH`: true runs `tests/*.setup.ts` first (Playwright's setup project) and starts every
 *   test logged in with the state saved to `AUTH_STATE_FILE`
 *
 * Failed tests keep a screenshot, a video and a trace. Reports: console, `playwright-report/`
 * (HTML), `reports/junit.xml` and the QAFundix dashboard (`reports/qafundix/latest/index.html`). Anything in `overrides` wins; `use` is merged key by key.
 */
export function defineWebConfig(
  overrides: PlaywrightTestConfig = {},
  options: WebConfigOptions = {},
): PlaywrightTestConfig {
  const env = options.env ?? new EnvironmentManager();
  const ci = env.getBoolean('CI', false);
  // getUrl validates the value; require() explains what is missing when there is no default.
  const baseURL =
    env.getUrl('BASE_URL') ?? new URL(options.defaultBaseUrl ?? env.require('BASE_URL'));
  const workers = env.getNumber('WORKERS', undefined, { integer: true, min: 1 });
  const browsers = readBrowsers(env);
  const useAuth = env.getBoolean('USE_AUTH', false);

  const browserProjects = browsers.map((name) => ({
    name,
    use: {
      ...devices[BROWSER_DEVICES[name]],
      ...(useAuth ? { storageState: AUTH_STATE_FILE } : {}),
    },
    ...(useAuth ? { dependencies: ['setup'] } : {}),
  }));

  return defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: ci,
    retries: env.getNumber('RETRIES', ci ? 2 : 0, { integer: true, min: 0 }),
    ...(workers === undefined ? {} : { workers }),
    reporter: defaultReporters(ci, 'web'),
    projects: useAuth
      ? [{ name: 'setup', testMatch: /.*\.setup\.ts/ }, ...browserProjects]
      : browserProjects,
    ...overrides,
    use: {
      baseURL: baseURL.toString(),
      headless: env.getBoolean('HEADLESS', true),
      screenshot: 'only-on-failure',
      video: 'retain-on-failure',
      trace: 'retain-on-failure',
      ...overrides.use,
    },
  });
}

function readBrowsers(env: EnvironmentManager): BrowserName[] {
  const list = env.get('BROWSERS')?.trim();
  if (!list) return [env.oneOf('BROWSER', BROWSER_NAMES, 'chromium')];
  const names = [
    ...new Set(
      list
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
  const unknown = names.filter((name) => !(BROWSER_NAMES as string[]).includes(name));
  if (unknown.length || names.length === 0) {
    // Same style as EnvironmentManager's errors: name the variable and the rule, not the value.
    throw new FrameworkError(
      `Environment variable BROWSERS must be a comma-separated list of: ${BROWSER_NAMES.join(', ')}`,
      { code: ERROR_CODES.INVALID_ENVIRONMENT_VARIABLE, metadata: { variable: 'BROWSERS' } },
    );
  }
  return names as BrowserName[];
}
