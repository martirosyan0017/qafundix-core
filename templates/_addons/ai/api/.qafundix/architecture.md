# Architecture

```text
tests/*.spec.ts ──uses──▶ src/fixtures.ts ──creates──▶ src/clients/*.client.ts ──uses──▶ ApiClient (qafundix/api)
      │                                                        │
      └── data from src/data/                                  └── schemas from src/schemas/ (Zod)
playwright.config.ts ── defineApiConfig() from qafundix/api, settings from .env
```

| Layer         | Responsibility                                                | Must not                                        |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------- |
| Tests         | Business expectations: values, rules, error cases             | Build URLs or headers by hand                   |
| Clients       | One per resource: paths, query, body, schema, expected status | Assert business rules                           |
| Schemas       | The shape a response must have (and its TypeScript type)      | Accept anything (`z.any()`) to make a test pass |
| Data builders | Valid inputs with overrides                                   | Depend on response data of other tests          |

## Request flow

`ApiClient` adds the base URL headers and authentication (`API_TOKEN` → bearer), sends the
request with Playwright's `APIRequestContext` (cookies are kept per test), checks the status
(2xx unless `expectStatus`), validates the body with `schema` and logs method, path, status and
duration. It never logs headers, bodies or query strings. Errors carry codes:
`API_UNEXPECTED_STATUS`, `API_INVALID_RESPONSE`.

## Reports

| Output        | Where                                   |
| ------------- | --------------------------------------- |
| HTML report   | `playwright-report/` (`npm run report`) |
| JUnit XML     | `reports/junit.xml`                     |
| Request lines | console, with `LOG_LEVEL=debug`         |

## What QAFundix adds, and what it leaves to Playwright

QAFundix adds `ApiClient` (status and schema checks, safe retries, safe logs), auth helpers
(`bearerAuth`, `basicAuth`, `apiKeyAuth`), the `api`/`env`/`logger` fixtures and
`defineApiConfig`. Requests, cookies, multipart uploads, parallel runs and reporting are
Playwright's.
