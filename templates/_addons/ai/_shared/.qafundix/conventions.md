# Conventions

These apply to every change, by people and by AI agents. Module-specific rules are in
`AGENTS.md`.

## Evidence before code

| You need                          | Take it from                                                                                   | Never                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A selector or locator             | The running app (DOM, accessibility tree, Appium Inspector), or an existing page/screen object | Guess from a screenshot or a "typical" app |
| An endpoint, field or status code | The API specification (OpenAPI), the existing client, or a real response                       | Assume REST conventions                    |
| A table, column or constraint     | The migrations or `information_schema` of the test database                                    | Assume names                               |
| An expected result                | The requirement, ticket or acceptance criteria                                                 | Copy what the app currently does           |

If the evidence is missing, stop and ask for it. Write down where each value came from in the
pull request description.

## Tests

- One behaviour per test. The title says what should happen, in plain words.
- Arrange, act, assert. Assertions live in tests; page, screen and service objects never assert
  business rules.
- Tests are independent: no shared mutable state, no order dependence, own test data.
- Create test data through APIs, factories or `seed`, never by hand in a shared environment.
- Clean up what you create (`afterEach`, `rollbackAfter`). Never delete data you did not create.
- No fixed sleeps. Wait for a condition: web-first assertions, `waitForDisplayed`, `waitFor`.

## Tags

| Tag               | Meaning                                          | Runs                              |
| ----------------- | ------------------------------------------------ | --------------------------------- |
| `@smoke`          | A few fast tests proving the system works at all | Every pull request                |
| `@regression`     | The full suite: every test has this tag          | Nightly, before releases          |
| `@critical`       | Business-critical paths                          | First; a failure blocks a release |
| `@feature:<name>` | Groups tests by feature                          | `--grep @feature:checkout`        |
| `@req:<id>`       | Links a test to a requirement or ticket          | Traceability                      |

## Naming

| What          | Pattern                                          | Example                      |
| ------------- | ------------------------------------------------ | ---------------------------- |
| Test file     | `<feature>.spec.ts` / `<feature>.test.ts`        | `checkout.spec.ts`           |
| Page object   | `<name>.page.ts`, class `<Name>Page`             | `LoginPage`                  |
| Screen object | `<name>.screen.ts`, class `<Name>Screen`         | `LoginScreen`                |
| Component     | `<name>.component.ts`, class `<Name>`            | `NavBar`                     |
| API client    | `<resource>.client.ts`, class `<Resource>Client` | `OrdersClient`               |
| Data builder  | `new<Thing>()`                                   | `newUser({ role: 'admin' })` |

## Secrets and settings

- Settings come from `.env` through `EnvironmentManager` (`env.require('NAME')`, `env.getUrl`, …).
- Every new setting goes into `.env.example` with a comment and a safe example value.
- Never commit `.env`, tokens, passwords, cookies or saved login state.
- The QAFundix logger hides keys like `password`, `token`, `secret`, `authorization`. Do not
  work around it, and never log request bodies with credentials.

## Never, to make a test pass

- Delete or skip a test, or add `.only`
- Remove or loosen an assertion, or change an expected value without a requirement
- Raise a timeout without finding out why the step is slow
- Catch and ignore an error
- Point the tests at production
