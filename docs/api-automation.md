# API automation: Playwright API testing

[← Back to README](../README.md)

## Create the project

```bash
npx qafundix create my-api-tests --module api
cd my-api-tests
npm test
```

Installs: `qafundix`, `@playwright/test` (no browser download), `zod`, TypeScript, ESLint,
Prettier. Nothing from Web browsers, Mobile or Database.

## What `qafundix/api` gives you

```ts
// playwright.config.ts
import { defineApiConfig } from 'qafundix/api';

export default defineApiConfig();
```

`defineApiConfig` reads `API_BASE_URL`, `WORKERS` and `RETRIES`, sends `Accept: application/json`
and writes an HTML report.

`test` from `qafundix/api` adds `env`, `logger` and `api`, an `ApiClient` for `API_BASE_URL` that
sends `Authorization: Bearer $API_TOKEN` when `API_TOKEN` is set.

```ts
import { z } from 'zod';
import { expect, test } from 'qafundix/api';

const userSchema = z.object({ id: z.number(), email: z.string().email() });

test('returns a user', async ({ api }) => {
  const { body } = await api.get('/users/1', { schema: userSchema, retries: 2 });
  expect(body.id).toBe(1); // body is typed from the schema
});

test('rejects an unknown user', async ({ api }) => {
  const { status } = await api.get('/users/0', { expectStatus: 'any' });
  expect(status).toBe(404);
});
```

What every request does:

- **Status check:** 2xx unless `expectStatus` says otherwise (`201`, `[200, 204]` or `'any'`).
  A wrong status throws `API_UNEXPECTED_STATUS`.
- **Schema check:** with `schema`, the body is validated and typed. A mismatch throws
  `API_INVALID_RESPONSE` listing each broken field, without the received values.
- **Safe retries:** `retries` works only for GET, HEAD and OPTIONS, on 5xx answers and network
  errors. Writes are never sent twice.
- **Safe logs:** at `LOG_LEVEL=debug`, one line per request with method, path, status and
  duration. Headers, bodies and the query string are never logged.

## Authentication

```ts
import { ApiClient, apiKeyAuth, basicAuth, bearerAuth } from 'qafundix/api';

new ApiClient(request, { auth: bearerAuth(env.require('API_TOKEN')) });
new ApiClient(request, { auth: apiKeyAuth('X-API-Key', env.require('API_KEY')) });
new ApiClient(request, { auth: basicAuth('qa-user', env.require('API_PASSWORD')) });
// A token from a login call, fetched before every request:
new ApiClient(request, { auth: bearerAuth(() => tokenCache.get()) });
```

## Uploads, cookies, chained requests

```ts
const file = {
  name: 'report.csv',
  mimeType: 'text/csv',
  buffer: await readFile('data/report.csv'),
};
await api.post('/uploads', { multipart: { file, note: 'nightly' }, expectStatus: 201 });
```

- Cookies set by a response are kept for the rest of the test (Playwright's request context).
- Chained requests: use the result of one call in the next (`tests/crud.spec.ts` creates,
  updates and deletes, and cleans up in `afterEach` if a step fails).
- Boundaries: `tests/boundaries.spec.ts` runs `boundaryValues({ min: 1, max: 100 })` against the
  documented id range.

## Contract checks (add-on)

`--capabilities …,contract` adds `src/contracts/` with a JSON Schema per response and
`contractViolations(schemaFile, body)` (ajv). Copy the schemas from your API's OpenAPI document,
so tests fail when the API breaks its published contract. Zod schemas stay for typing.

## Problems

| Symptom                                             | Fix                                                                    |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| `Required environment variable API_BASE_URL ...`    | Set `API_BASE_URL` in `.env`                                           |
| `getaddrinfo ENOTFOUND`                             | Check the URL and your network or VPN                                  |
| `retries is only allowed for GET, HEAD and OPTIONS` | Retrying a write could repeat it; handle that case in the test instead |
| `returned a body that does not match the schema`    | The message lists each field and rule; update the API or the schema    |
