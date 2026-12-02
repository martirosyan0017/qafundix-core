# {{projectName}}

Web UI tests with [Playwright](https://playwright.dev) and [QAFundix](https://github.com/martirosyan0017/qafundix-core).

## Run

```bash
npm install            # also downloads Chromium
npm run doctor         # checks Node.js, browsers, .env and BASE_URL, with fixes
npm run test:smoke     # the fast @smoke tests
npm test               # every test, headless
npm run report         # opens the HTML report
```

| Command                   | What it does                                      |
| ------------------------- | ------------------------------------------------- |
| `npm run test:regression` | Every `@regression` test (the full suite)         |
| `npm run test:headed`     | Shows the browser                                 |
| `npm run test:debug`      | Step through a test with the Playwright Inspector |
| `npm run typecheck`       | TypeScript check                                  |
| `npm run lint`            | ESLint                                            |
| `npm run format`          | Prettier (`format:check` only reports)            |

Run one file: `npx playwright test tests/home.spec.ts`. One feature:
`npx playwright test --grep @feature:navigation`.

## Settings

Settings live in `.env` (created from `.env.example`; git ignores it):

| Variable    | Default                | Meaning                                                             |
| ----------- | ---------------------- | ------------------------------------------------------------------- |
| `BASE_URL`  | https://playwright.dev | Site under test                                                     |
| `BROWSERS`  | chromium               | Comma-separated: chromium, firefox, webkit (install the extra ones) |
| `HEADLESS`  | true                   | false shows the browser                                             |
| `WORKERS`   | Playwright's default   | Tests run in parallel                                               |
| `RETRIES`   | 2 on CI, 0 locally     | Retries for a failed test                                           |
| `USE_AUTH`  | false                  | true logs in once (`tests/auth.setup.ts`) and reuses the session    |
| `LOG_LEVEL` | info                   | trace, debug, info, warn, error                                     |

## Project layout

```
playwright.config.ts   QAFundix defaults: reports, screenshots, video and trace on failure
src/pages/             page objects: one class per page, with its locators and actions
src/components/        component objects: UI parts shared by pages (the navigation bar)
src/fixtures.ts        makes page objects available in tests by name
src/data/              test data, read from the real site
tests/                 the tests (home, navigation, network mocking, login setup)
```

## Write a test

1. Add a page object in `src/pages/` that extends `BasePage` from `qafundix/web`, with locators
   you read from the page (`npx playwright codegen <url>`).
2. Register it in `src/fixtures.ts`.
3. Use it in a test and tag it: `test('…', { tag: ['@regression'] }, async ({ loginPage }) => { … })`.

Every test also gets `logger` (hides secrets such as passwords and tokens) and `env` (typed
access to `.env`).

## Log in once

Set `USE_AUTH=true` plus `AUTH_LOGIN_PATH`, `AUTH_EMAIL` and `AUTH_PASSWORD` in `.env`.
`tests/auth.setup.ts` logs in through the API before the tests and saves the session to
`playwright/.auth/` (git-ignored); every test then starts logged in. Adapt the setup to your
application's login request.

## Reports

- QAFundix dashboard in `reports/qafundix/latest/index.html` (`npm run dashboard`): result, pass rate,
  every test by feature with errors and screenshots, and earlier runs in `reports/qafundix/runs/`
- HTML report in `playwright-report/` (`npm run report`)
- Your own logo and colours on the dashboard: put `logo.svg` and `favicon.svg` in `branding/`,
  or see [dashboard branding](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md#branding-and-settings)
- JUnit XML in `reports/junit.xml` for CI dashboards
- Screenshot, video and trace of each failed test in `test-results/`
  (`npx playwright show-trace test-results/<test>/trace.zip`)

## Working with an AI agent

If the project has `AGENTS.md`, Claude Code, Codex, Cursor and GitHub Copilot follow its rules
and the step-by-step guides in `.qafundix/workflows/`.
