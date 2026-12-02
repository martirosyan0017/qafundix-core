# {{projectName}}

API tests with [Playwright's request API](https://playwright.dev/docs/api-testing),
[Zod](https://zod.dev) schemas and [QAFundix](https://github.com/martirosyan0017/qafundix-core).
No browser is downloaded.

## Run

```bash
npm install
npm run doctor           # checks Node.js, .env and that API_BASE_URL answers, with fixes
npm run test:smoke       # the fast @smoke tests
npm test                 # every test
npm run report           # opens the HTML report
```

Also: `npm run test:regression` (full suite), `npm run test:debug`, `npm run typecheck`,
`npm run lint`, `npm run format`. Run one file: `npx playwright test tests/posts.spec.ts`.

The example tests call [JSONPlaceholder](https://jsonplaceholder.typicode.com), a free fake API:
reading, filtering, 404s, a create–update–delete chain, and boundary tests on its real id ranges.
Point `API_BASE_URL` at your own API and replace the examples.

## Settings

Settings live in `.env` (created from `.env.example`; git ignores it):

| Variable       | Default              | Meaning                                     |
| -------------- | -------------------- | ------------------------------------------- |
| `API_BASE_URL` | (required)           | API under test                              |
| `API_TOKEN`    | not set              | When set, sent as `Authorization: Bearer …` |
| `WORKERS`      | Playwright's default | Tests run in parallel                       |
| `RETRIES`      | 2 on CI, 0 locally   | Retries for a failed test                   |
| `LOG_LEVEL`    | info                 | debug shows one line per request            |

## Project layout

```
playwright.config.ts   QAFundix API defaults
src/schemas/           Zod schemas: what each response must look like
src/clients/           one client per resource: paths, schemas, expected status codes
src/data/              test data builders
src/fixtures.ts        makes clients available in tests by name
tests/                 the tests (posts, crud, boundaries)
```

Reports: the QAFundix dashboard (`reports/qafundix/latest/index.html`, `npm run dashboard`),
`playwright-report/` (HTML) and `reports/junit.xml`.

Your own logo and colours on the dashboard: put `logo.svg` and `favicon.svg` in `branding/`, or see
[dashboard branding](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md#branding-and-settings).
Tag every test `@regression`, the
fastest critical ones also `@smoke`.

## How a request is checked

```ts
const { body } = await api.get('/posts/1', { schema: postSchema, retries: 2 });
```

- The status must be 2xx unless you pass `expectStatus` (`201`, `[200, 204]`, or `'any'`).
- With `schema`, the body is validated and typed; a mismatch lists every broken field.
- `retries` is allowed only for GET, HEAD and OPTIONS, so writes are never sent twice.
- Logs show method, path, status and duration, never headers, bodies or the query string.

## Authentication

`API_TOKEN` covers bearer tokens. For other schemes, create a client in `src/fixtures.ts`:

```ts
import { ApiClient, apiKeyAuth, basicAuth, bearerAuth } from 'qafundix/api';

new ApiClient(request, { auth: apiKeyAuth('X-API-Key', env.require('API_KEY')) });
new ApiClient(request, { auth: basicAuth('qa-user', env.require('API_PASSWORD')) });
new ApiClient(request, { auth: bearerAuth(async () => fetchTokenFromLogin()) });
```

## Uploads

```ts
const file = {
  name: 'report.csv',
  mimeType: 'text/csv',
  buffer: await readFile('data/report.csv'),
};
await api.post('/uploads', { multipart: { file }, expectStatus: 201 });
```

## Working with an AI agent

If the project has `AGENTS.md`, Claude Code, Codex, Cursor and GitHub Copilot follow its rules
and the step-by-step guides in `.qafundix/workflows/`. If it has `.github/workflows/tests.yml`,
add `API_TOKEN` as a secret under **Settings → Secrets and variables → Actions**.
