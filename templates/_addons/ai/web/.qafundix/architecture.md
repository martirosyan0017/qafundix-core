# Architecture

```text
tests/*.spec.ts ──uses──▶ src/fixtures.ts ──creates──▶ src/pages/*.page.ts ──uses──▶ src/components/*
      │                         │                              │
      │                         └── extends qafundix/web `test` (env, logger fixtures)
      └── data from src/data/          page objects extend `BasePage` from qafundix/web
playwright.config.ts ── defineWebConfig() from qafundix/web, settings from .env
```

| Layer        | Responsibility                                   | Must not                                    |
| ------------ | ------------------------------------------------ | ------------------------------------------- |
| Tests        | Describe behaviour, assert outcomes              | Contain locators or raw `page.click` chains |
| Page objects | Locators and user actions for one page           | Assert business rules                       |
| Components   | Locators scoped to one reusable UI part (`root`) | Know which page they are on                 |
| Fixtures     | Create page objects and shared setup per test    | Hold state between tests                    |
| Data         | Inputs and expected values from requirements     | Be computed from the app under test         |

## What runs where

- `defineWebConfig()` reads `BASE_URL`, `BROWSERS`, `HEADLESS`, `WORKERS`, `RETRIES`, `USE_AUTH`.
- Every test runs in a fresh browser context: no shared cookies or storage unless `USE_AUTH=true`,
  which logs in once (`tests/auth.setup.ts`) and loads the saved state into each test.
- Tests run in parallel (`fullyParallel`). CI retries failures twice and marks them flaky.

## Reports and diagnostics

| Output                                         | Where                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| HTML report (steps, screenshots, video, trace) | `playwright-report/` (`npm run report`)                          |
| JUnit XML for CI dashboards                    | `reports/junit.xml`                                              |
| Failure artifacts                              | `test-results/<test>/` (`npx playwright show-trace …/trace.zip`) |

## What QAFundix adds, and what it leaves to Playwright

QAFundix adds: settings from `.env`, the `env`/`logger` fixtures (secrets hidden), `BasePage`,
`BaseComponent`, CI-ready reporters, the login-setup wiring. Everything else is plain Playwright:
locators, assertions, `page.route`, tracing, sharding, UI mode. Use the Playwright docs for those.
