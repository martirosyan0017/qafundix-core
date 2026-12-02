# Web automation: Playwright

[← Back to README](../README.md)

## Create the project

```bash
npx qafundix create my-web-tests --module web
cd my-web-tests
npm test
npm run report
```

Installs: `qafundix`, `@playwright/test`, TypeScript, ESLint, Prettier. Chromium is downloaded
during install. Nothing from Mobile, API-only or Database.

## What `qafundix/web` gives you

```ts
// playwright.config.ts
import { defineWebConfig } from 'qafundix/web';

export default defineWebConfig({ timeout: 60_000 }); // your Playwright options win
```

`defineWebConfig` reads `BASE_URL`, `BROWSER` (chromium, firefox, webkit), `HEADLESS`, `WORKERS`
and `RETRIES` from `.env`, turns on `forbidOnly` and 2 retries in CI, writes an HTML report and
keeps a screenshot, video and trace of every failed test.

```ts
// src/fixtures.ts
import { test as base } from 'qafundix/web';
import { LoginPage } from './pages/login.page.js';

export const test = base.extend<{ loginPage: LoginPage }>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
});
export { expect } from 'qafundix/web';
```

`test` is Playwright's `test` plus two fixtures: `env` (typed `.env` access) and `logger` (a
logger that hides secrets and tags every line with the test title).

```ts
// src/pages/login.page.ts
import { BasePage } from 'qafundix/web';

export class LoginPage extends BasePage {
  readonly path = '/login';
  readonly email = this.page.getByLabel('Email');
  readonly password = this.page.getByLabel('Password');

  override async waitUntilReady() {
    await this.email.waitFor();
  }

  async logIn(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.page.getByRole('button', { name: 'Log in' }).click();
  }
}
```

```ts
// tests/login.spec.ts
import { expect, test } from '../src/fixtures.js';

test('a user can log in', async ({ loginPage, env, page }) => {
  await loginPage.open();
  await loginPage.logIn(env.require('USER_EMAIL'), env.require('USER_PASSWORD'));
  await expect(page).toHaveURL(/dashboard/);
});
```

## Components, several browsers, login reuse

- **Component objects** for UI parts shared by pages: `class NavBar extends BaseComponent`, with
  locators scoped to `this.root` (see `src/components/nav-bar.component.ts`).
- **Several browsers:** `BROWSERS=chromium,firefox,webkit` creates one Playwright project per
  browser (install them first: `npx playwright install firefox webkit`).
- **Log in once:** `USE_AUTH=true` runs `tests/auth.setup.ts` first (Playwright's setup project)
  and starts every test with the saved session from `AUTH_STATE_FILE` (`playwright/.auth/`,
  git-ignored). The example logs in through the API; adapt it to your application.
- **Mocking:** `page.route` (see `tests/network.spec.ts`): answer a request yourself or block it.

## Tags, reports and CI

- `npm run test:smoke` / `test:regression` select `@smoke` / `@regression`;
  `npx playwright test --grep @feature:checkout` runs one feature.
- Reports: `playwright-report/` (HTML, `npm run report`) and `reports/junit.xml`.
- CI (GitHub Actions add-on): smoke on pull requests, nightly regression in 2 shards merged into
  one HTML report.

## Add-ons

- **Accessibility** (`--capabilities …,accessibility`): `tests/accessibility.spec.ts` scans pages
  with axe-core for WCAG A/AA problems and attaches the findings to the report.
- **Visual** (`…,visual`): `tests/visual.spec.ts` uses Playwright's `toHaveScreenshot`. The first
  run writes the baselines; `npm run test:visual:update` accepts intended changes. Baselines
  differ per browser and operating system: create them where the tests run.
- **Test data** (`…,test-data`): Faker-based builders in `src/data/`.

## Problems

| Symptom                               | Fix                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `Executable doesn't exist at ...`     | `npx playwright install chromium` (or the browser you set in `BROWSER`)       |
| `Host system is missing dependencies` | Linux: `npx playwright install --with-deps chromium`                          |
| `BASE_URL must be an absolute URL`    | Include the scheme: `https://shop.example.com`                                |
| Tests pass locally but time out in CI | Lower `WORKERS`, or raise the timeout: `defineWebConfig({ timeout: 60_000 })` |
