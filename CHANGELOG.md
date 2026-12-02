# Changelog

All notable changes to QAFundix are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-12-02

First public release.

- **`npx qafundix create`**: creates a ready-to-run test project for Web (Playwright), Mobile
  (WebdriverIO + Appium, Android and iOS), API (Playwright request API) or Database (PostgreSQL).
  Each project installs only its own tools and has the same commands: `test`, `test:smoke`,
  `test:regression`, `test:debug`, `dashboard`, `typecheck`, `lint`, `format`, `doctor`.
- **Optional capabilities**: AI agent support (`AGENTS.md`, `CLAUDE.md`, `.qafundix/`) and GitHub
  Actions on by default; accessibility, visual regression, API contract checks and test data
  factories when you choose them.
- **`qafundix doctor`**: checks Node.js, dependencies, `.env`, browsers, Android/iOS tools and the
  database connection, with a fix for every problem.
- **Test execution dashboard** (`qafundix/report`): a branded HTML report after every run, with
  pass rate, totals, run details, results by feature, errors, screenshots, filters, run history
  and one-file download. Secrets are redacted. QAFundix design by default; your own logo,
  favicon and colours are optional.
- **Core** (`qafundix`): typed settings from `.env`, logging that hides secrets, framework errors
  with codes, `retry` and `waitFor`, test-design helpers and shared tags.
- **Modules**: `qafundix/web` (page and component objects, several browsers, login reuse),
  `qafundix/api` (service clients, auth, uploads, schemas), `qafundix/mobile` (screens, gestures,
  deep links, WebViews, several devices), `qafundix/database` (transactions, seeding, schema
  assertions, a production guard).
- Requires Node.js 22.12 or newer. `npm audit` reports no vulnerabilities in the package; see
  [Supported versions](docs/compatibility.md) for one known advisory inside an Appium driver.
