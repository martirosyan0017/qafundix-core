# Test execution dashboard

Every QAFundix project writes a branded dashboard after each test run, whether it passes, fails
or is stopped part-way:

```
reports/qafundix/
  latest/index.html            the newest run (open with `npm run dashboard`)
  latest/results.json          the same data as JSON
  runs/2026-12-01/20261201-115019-4f2a/
    index.html                 every run is kept, by date and run id
    results.json
    attachments/               videos, traces (screenshots are inside index.html)
  history.json                 one line per run, newest first
```

The page is one self-contained HTML file: no internet, fonts or server needed. **Download report**
saves it as a single file (results and failure screenshots included) to send by e-mail, Slack or
Teams. Videos and traces stay as links next to the run.

## What it shows

- **Header:** QAFundix Ecosystem, the report title, company, project and module, the overall
  **PASSED / FAILED** result and the download button. The browser tab shows the QAFundix icon and
  a title such as `✓ Smoke · 24/24 passed · checkout-tests — QAFundix` (your company name when set).
- **Summary:** pass-rate ring, totals for passed, failed, blocked, skipped and not run, the
  duration, and a bar of recent runs (click one to open it).
- **Run details:** start time, environment, execution type, platform, device or browser,
  operating system, local or CI run (with a link to the CI run), base URL, Qase status, run id
  and the command that was run.
- **Results:** grouped by feature, then spec file. Each test shows its status, Qase ID, title,
  `describe` path, browser or device, and duration. Failed tests open to show the error, where it
  happened, the stack trace, screenshots (click to enlarge), video and trace links, and logs.
- **Filters:** by status, by feature, search by title, file or Qase ID (press `/`), expand or
  collapse all.

The run is **PASSED** only when at least one test passed, nothing failed, nothing was left
unrun and the run was not stopped. The pass rate is passed ÷ (passed + failed + not run):
skipped and blocked tests do not count against it.

## How each module creates it

| Module           | How                                                                              | Set up by                                 |
| ---------------- | -------------------------------------------------------------------------------- | ----------------------------------------- |
| Web, API         | Playwright reporter `qafundix/report/playwright`                                 | `defineWebConfig()` / `defineApiConfig()` |
| Database         | Node.js test reporter `qafundix/report/node-test`                                | the `test` scripts in package.json        |
| Mobile           | `writeJUnitDashboard()` from the WebdriverIO JUnit files and failure screenshots | `onComplete` in `wdio.conf.ts`            |
| Any other runner | `npx qafundix report --junit <file-or-folder>`                                   | your CI step or npm script                |

The dashboard reads the runner's real results. It never changes tests, assertions or the exit
code: a broken report prints a message instead of failing the run.

## Statuses and execution types

| Status  | When                                                                                       |
| ------- | ------------------------------------------------------------------------------------------ |
| Passed  | the test passed (also after a retry: then it is marked **flaky**)                          |
| Failed  | it failed or timed out                                                                     |
| Blocked | skipped with `test.fixme()`, a `@blocked` tag, or a skip reason that starts with "Blocked" |
| Skipped | skipped for any other reason (`test.skip()`, `it.skip`, Node.js `todo`)                    |
| Not run | it never ran: the run was stopped, a setup test failed, or `--max-failures` was reached    |

The execution type comes from the command: `--grep @smoke` → **Smoke**, `@sanity` → **Sanity**,
`@regression` → **Regression**, `@feature:cart` → **Feature: cart**, one test → **Single**, named
spec files or another filter → **Feature**, `--last-failed` → **Rerun**, everything → **Full**.
Set `QAFUNDIX_RUN_TYPE=Nightly` (or any name) to choose it yourself.

## Branding and settings

The dashboard uses the **QAFundix design by default**: the QAFundix logo and favicon, a black
header and orange accents. A project that uses QAFundix can switch to its own brand in three ways
(you can combine them; package.json wins over the folder and environment variables).

### 1. Drop files into `branding/` (no settings)

```
branding/
  logo.svg       your logo for the header (or .png, .jpg, .jpeg, .webp)
  favicon.svg    your browser-tab icon (or .png, .ico)
```

They are picked up automatically and embedded in every report. Remove them to go back to the
QAFundix logo and favicon.

### 2. A `qafundix.report` block in `package.json`

Everything is optional; leave out what you want to keep from QAFundix.

```json
{
  "qafundix": {
    "report": {
      "company": "Acme",
      "product": "Acme Quality Hub",
      "project": "Checkout tests",
      "title": "Checkout regression report",
      "logo": "assets/acme-logo.svg",
      "favicon": "assets/acme-icon.png",
      "theme": { "accent": "#2563EB", "header": "#F1F5F9" },
      "environment": "staging",
      "keepRuns": 50,
      "qase": { "project": "CHK" }
    }
  }
}
```

- `theme.accent` colours the header line, small headings, links, Qase IDs and duration bars.
- `theme.header` is the header background. On a light header the text, the download button and
  the default logo switch to dark automatically.
- Colours must be hex values (`#2563EB` or `#26E`); anything else is ignored with a warning, so a
  typo can never break the page.
- Status colours (green passed, red failed, purple blocked, grey skipped and not run) stay the
  same in every brand, so results read the same everywhere.

### 3. Environment variables (CI)

```bash
QAFUNDIX_COMPANY=Acme QAFUNDIX_REPORT_ACCENT=#2563EB npm test
```

| Setting              | Default                                                               | Environment variable                   |
| -------------------- | --------------------------------------------------------------------- | -------------------------------------- |
| `company`            | QAFundix                                                              | `QAFUNDIX_COMPANY`                     |
| `product`            | QAFundix Ecosystem                                                    | `QAFUNDIX_PRODUCT`                     |
| `project`            | `name` in package.json                                                | `QAFUNDIX_PROJECT`                     |
| `title`              | `<project> test report`                                               | `QAFUNDIX_REPORT_TITLE`                |
| `logo`               | `branding/logo.*`, else the QAFundix logo (up to 512 KB)              | `QAFUNDIX_REPORT_LOGO`                 |
| `favicon`            | `branding/favicon.*`, else the QAFundix favicon (up to 512 KB)        | `QAFUNDIX_REPORT_FAVICON`              |
| `theme.accent`       | `#F88818` (QAFundix orange)                                           | `QAFUNDIX_REPORT_ACCENT`               |
| `theme.header`       | `#0B0B0C` (QAFundix black)                                            | `QAFUNDIX_REPORT_HEADER`               |
| `environment`        | `QAFUNDIX_ENV`, `TEST_ENV`, `ENVIRONMENT` or `NODE_ENV`, else `local` |                                        |
| `executionType`      | from the command (see above)                                          | `QAFUNDIX_RUN_TYPE`                    |
| `platform`, `device` | from the runner                                                       | `QAFUNDIX_PLATFORM`, `QAFUNDIX_DEVICE` |
| `outputDir`          | `reports/qafundix`                                                    | `QAFUNDIX_REPORT_DIR`                  |
| `keepRuns`           | `0` (keep every run)                                                  |                                        |
| `screenshots`        | `embed` (`none` leaves them out)                                      | `QAFUNDIX_REPORT_SCREENSHOTS=none`     |
| `redact`             | see below                                                             |                                        |

Playwright projects can also pass the same options to the reporter:
`defineWebConfig({ reporter: [['list'], ['qafundix/report/playwright', { title: 'Nightly' }]] })`.

The browser tab shows your favicon and ends with your company name. The footer always says
"Generated by QAFundix Ecosystem".

## Qase

Qase is optional; the dashboard works the same without it.

- **Qase IDs** are read from `@qase:123` tags, `qase`/`QaseID` annotations (the official Qase
  reporters add these) and `(Qase ID: 123)` in titles. With a Qase project code they are shown as
  `CHK-123` and link to the case. IDs are never invented.
- **Status** comes from the standard Qase settings: `QASE_MODE` (`testops`, `report` or `off`),
  `QASE_TESTOPS_PROJECT`, `QASE_TESTOPS_RUN_ID` and whether `QASE_TESTOPS_API_TOKEN` is set (the
  token itself is never read into the report). A missing setting is named on the dashboard.
- The dashboard only **shows** Qase information. It never creates Qase runs or sends results;
  that stays with the Qase reporter you configure.

## Privacy and redaction

Before anything is written, error messages, stack traces, logs, titles and the run command are
cleaned. Hidden values:

- values of keys such as password, token, secret, API key, authorization, cookie, session, PIN,
  CVV/CVC, OTP, card number, IBAN, account number and security code (`key=value`,
  `key: value`, `"key": "value"`);
- `Bearer`/`Basic` credentials, JWTs, passwords inside URLs and well-known API key formats;
- text typed into password, PIN, OTP or card fields in code frames
  (`getByLabel('Password').fill('…')`);
- card numbers (only the last four digits stay).

Add your own with `"redact": { "keys": ["national_id"] }` (or `patterns` in code).

**Screenshots cannot be redacted after they are taken.** Hide sensitive areas when the
screenshot is taken (Playwright's `mask` option), turn embedding off with
`QAFUNDIX_REPORT_SCREENSHOTS=none`, and check screenshots before you share a downloaded report.

## CI

The generated GitHub Actions workflows already upload `reports/`. The web regression job merges
its shards into one dashboard with
`npx playwright merge-reports --reporter html,qafundix/report/playwright ./all-blob-reports`.
On CI the dashboard shows the provider (GitHub Actions, GitLab CI, Jenkins, Azure Pipelines,
CircleCI, Bitbucket) and links to the run.

## Using it in other projects

`qafundix/report` does not depend on any test framework, so any Node.js automation project can
use it:

```ts
import { writeJUnitDashboard, saveDashboard } from 'qafundix/report';

// From JUnit XML written by any runner (Jest, Vitest, pytest, Maven, Cypress, ...)
writeJUnitDashboard({ junit: 'reports/junit.xml', module: 'other', title: 'Payments API' });
```

Or from the command line: `npx qafundix report --junit reports/junit --open`.
`saveDashboard(tests, facts)` takes results you collect yourself (see the `ReportTest` type).

## Brand assets

The logo, symbol, wordmark, compact logo and favicons are in
[`assets/brand/`](../assets/brand/README.md). They are generated from `src/report/brand.ts`, the
same drawing the dashboard uses.
