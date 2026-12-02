import { test as base, type PlaywrightTestConfig } from '@playwright/test';
import { createLogger, EnvironmentManager, type Logger } from '../../core/index.js';

/** Fixtures QAFundix adds to Playwright's own (`page`, `request`, …) in qafundix/web and /api. */
export interface QafundixFixtures {
  /** Typed access to environment variables and `.env`. */
  env: EnvironmentManager;
  /** Logger for the current test; every line includes the test title and project. */
  logger: Logger;
}

/** Worker-scoped fixtures: one root logger per Playwright worker process. */
export interface QafundixWorkerFixtures {
  rootLogger: Logger;
}

/** Playwright's `test` with the `env` and `logger` fixtures. Shared by the web and api modules. */
export function createBaseTest(loggerName: string) {
  return base.extend<QafundixFixtures, QafundixWorkerFixtures>({
    rootLogger: [
      // Playwright requires an object pattern here, even when no other fixture is used.
      // eslint-disable-next-line no-empty-pattern
      async ({}, use) => {
        await use(createLogger(loggerName));
      },
      { scope: 'worker' },
    ],
    // eslint-disable-next-line no-empty-pattern
    env: async ({}, use) => {
      await use(new EnvironmentManager());
    },
    logger: async ({ rootLogger }, use, testInfo) => {
      await use(rootLogger.child({ test: testInfo.title, project: testInfo.project.name }));
    },
  });
}

/**
 * Reporters for every QAFundix Playwright project: readable console output, an HTML report,
 * JUnit XML for CI dashboards and the QAFundix dashboard (`reports/qafundix/latest/index.html`,
 * with history in `reports/qafundix/runs/`). On CI, failures are also annotated in the GitHub
 * pull request.
 */
export function defaultReporters(
  ci: boolean,
  module: 'web' | 'api' = 'web',
): NonNullable<PlaywrightTestConfig['reporter']> {
  return [
    [ci ? 'line' : 'list'],
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'reports/junit.xml' }],
    ['qafundix/report/playwright', { module }],
    ...(ci ? ([['github']] as const) : []),
  ];
}
