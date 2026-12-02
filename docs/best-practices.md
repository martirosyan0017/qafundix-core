# Best practices

[← Back to README](../README.md)

Short answers to the questions every automation project hits. Each starter project already
follows them.

## Where do I put my test?

| Module   | Test                            | Page / screen / client          | Data          |
| -------- | ------------------------------- | ------------------------------- | ------------- |
| Web      | `tests/<feature>.spec.ts`       | `src/pages/`, `src/components/` | `src/data/`   |
| Mobile   | `tests/specs/<feature>.spec.ts` | `tests/screens/`                | `tests/data/` |
| API      | `tests/<feature>.spec.ts`       | `src/clients/`, `src/schemas/`  | `src/data/`   |
| Database | `tests/<feature>.test.ts`       | `src/db.ts`                     | `src/data/`   |

## How do I write my first test?

Copy the example test next to it, rename it after your feature, replace the page/client and the
expected values with ones from your requirement, run it alone, then `npm run test:smoke`.

## How do I reuse login?

- **Web:** set `USE_AUTH=true`; `tests/auth.setup.ts` logs in once (through the API, which is
  fastest) and every test starts with that session. Saved sessions live in `playwright/.auth/`,
  which is git-ignored.
- **API:** `API_TOKEN` is sent as a bearer token; for other schemes use `basicAuth`, `apiKeyAuth`
  or `bearerAuth(() => fetchToken())`.
- **Mobile:** log in through the app once per spec file in `before`, or use `NO_RESET=true` to
  keep the app's session between runs.

## How do I manage test data?

- Build it in code (`newUser({ role: 'admin' })`), unique per test, valid unless the test is
  negative. The test-data add-on adds Faker; `FAKER_SEED` repeats a run.
- Create it through the fastest route: database `seed` or API before UI.
- Clean up what you created (`afterEach`, `db.rollbackAfter`). Never rely on data another test
  created.

## How do I design cases?

Start from the requirement, then use the helpers: `boundaryValues` (limits), `equivalenceClasses`
(categories), `decisionTable` (rule combinations). Test at the lowest level that proves the rule:
database or API before UI.

## How do I tag tests?

Every test `@regression`; a small, fast `@smoke` set; `@critical` for release blockers;
`@feature:<name>` to group; `@req:<id>` for traceability. `npm run test:smoke` and
`test:regression` select them.

## How do I debug a failure?

1. Run `npm run doctor` to rule out setup problems.
2. Run the failing test alone.
3. Read the artifacts: Playwright HTML report and trace (web, api), `reports/failures/` and
   `reports/logs/` (mobile), `LOG_LEVEL=debug` output (api, database).
4. Classify: product bug, test bug, environment, flaky or data.
5. Fix only that. A product bug is reported, not hidden by changing the test.

## How do I run tests in CI?

The GitHub Actions add-on is on by default: pull requests run code checks and `@smoke`; the
nightly schedule runs `@regression` (web in 2 shards with a merged report; mobile on an Android
emulator; database against a throwaway PostgreSQL). Put URLs in repository variables and tokens
in secrets, never in the workflow file.

## What never to do

Fixed sleeps, shared mutable state, tests that depend on order, selectors copied from generated
CSS classes, assertions that cannot fail, secrets in code, and tests against production.
