<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/martirosyan0017/qafundix-core/main/assets/brand/logo/qafundix-logo-on-dark.png">
    <img src="https://raw.githubusercontent.com/martirosyan0017/qafundix-core/main/assets/brand/logo/qafundix-logo-on-light.png" alt="QAFundix" width="420">
  </picture>
</p>

**One ecosystem. Complete QA automation. AI-ready by design.**

QAFundix creates ready-to-run test projects for Web, Mobile, API and Database testing. Every
project shares the same TypeScript Core (settings, logging without secrets, errors, retries,
test-design helpers), follows the same conventions, works with your AI coding agent, and installs
only what its module needs.

## Quick start

```bash
npx qafundix create
```

```
Welcome to QAFundix!

What type of automation project would you like to create?
❯ Web Automation       Playwright, browsers, page objects
  Mobile Automation    Appium + WebdriverIO, Android and iOS
  API Automation       Playwright API testing, schemas, auth
  Database Testing     PostgreSQL, transactions, safe cleanup

Add capabilities? (only what you pick is installed)
  ◼ AI agent support      ◼ GitHub Actions
  ◻ Accessibility checks  ◻ Visual regression  ◻ Contract checks  ◻ Test data factories
```

Pick a name and a folder, and QAFundix copies the starter project, installs it and shows the next
steps. Then:

```bash
cd my-web-tests
npm run doctor        # checks this machine and the project, with fixes
npm run test:smoke
```

You need [Node.js](https://nodejs.org) 22.12 or newer. Mobile projects need Node.js 22.23.4,
24.22.1 or 26.12.1 or newer (WebdriverIO's requirement) plus an emulator or device.

## The four modules

| Module   | Create it                               | What you get                                                                                                            |
| -------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Web      | `npx qafundix create --module web`      | Playwright Test, page and component objects, fixtures, login reuse, mocking, several browsers, HTML + JUnit, sharded CI |
| Mobile   | `npx qafundix create --module mobile`   | WebdriverIO + Appium + Mocha, screen objects, Android and iOS, several devices, gestures, deep links, WebViews          |
| API      | `npx qafundix create --module api`      | Playwright request API, service clients, auth helpers, Zod schemas, CRUD and boundary tests, uploads                    |
| Database | `npx qafundix create --module database` | PostgreSQL, tests that roll back by themselves, seeding, schema assertions, a production guard, Docker setup            |

Each project is independent: a Mobile project never installs Playwright, a Web project never
installs Appium, and a Database project installs neither. Every project has the same commands
(`test`, `test:smoke`, `test:regression`, `test:debug`, `dashboard`, `typecheck`, `lint`,
`format`, `doctor`), the same tags (`@smoke`, `@regression`, `@feature:<name>`, `@req:<id>`), a README and
`.env.example`.

## Test execution dashboard

After every run (passed, failed or stopped) each project writes a QAFundix dashboard to
`reports/qafundix/latest/index.html` and keeps every earlier run in `reports/qafundix/runs/`.
`npm run dashboard` opens it. It shows the result, pass rate, totals (passed, failed, blocked,
skipped, not run), environment, platform, execution type (Smoke, Sanity, Regression, Feature,
Single), Qase IDs, and every test grouped by feature with errors, screenshots and logs.
Secrets are redacted, and one click downloads the whole report as a single HTML file.
[More](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md)

## AI-ready

Projects come with `AGENTS.md` and a `.qafundix/` folder (architecture, conventions, commands,
examples and 13 step-by-step workflows), so Claude Code, Codex, Cursor and GitHub Copilot follow
the same rules: take selectors, endpoints and expected results from evidence, never weaken a
test, and validate with the project's real commands.
[How it works](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/ai-agents.md).

## Without questions (CI)

```bash
npx qafundix create checkout-tests --module web --capabilities ai,github-actions,accessibility --yes
npx qafundix create app-tests --module mobile --platform both --yes
npx qafundix create db-tests --module database --directory ./tests/db --no-install --yes
```

`npx qafundix --help` lists every option.

## Using Core in your own project

The CLI is optional. The building blocks are a normal npm package:

```bash
npm install qafundix
```

```ts
import { EnvironmentManager, boundaryValues, createLogger, retry } from 'qafundix';

const env = new EnvironmentManager(); // reads .env
const logger = createLogger('smoke', env); // level from LOG_LEVEL; hides passwords and tokens
const baseUrl = env.getUrl('BASE_URL', 'https://example.com');

const status = await retry(async () => (await fetch(baseUrl)).status, {
  attempts: 3,
  delayMs: 500,
});
logger.info('Health check finished', { status, baseUrl: baseUrl.origin });

boundaryValues({ min: 1, max: 100 }); // 0, 1, 2, 99, 100, 101, each marked valid or not
```

Module helpers live at `qafundix/web`, `qafundix/api`, `qafundix/mobile` and
`qafundix/database`. Each one needs only its own framework installed.

## Documentation

- [Getting started](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/getting-started.md) · [Best practices](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/best-practices.md) · [CLI and doctor](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/cli.md) · [Dashboard](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md) · [AI agents](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/ai-agents.md)
- Modules: [Web](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/web-automation.md) · [Mobile](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/mobile-automation.md) · [API](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/api-automation.md) · [Database](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/database-automation.md)
- Core: [Configuration](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/configuration.md) · [Logging](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/logging.md) · [Retry and waitFor](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/retry.md) · [Errors](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/errors.md) · [Utilities](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/utilities.md)
- [Architecture](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/architecture.md) · [Extending QAFundix](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/extending.md) · [Supported versions](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/compatibility.md) · [Troubleshooting](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/troubleshooting.md)

## License

[MIT](https://github.com/martirosyan0017/qafundix-core/blob/main/LICENSE)
