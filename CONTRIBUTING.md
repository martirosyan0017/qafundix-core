# Contributing to QAFundix

This page is for working on QAFundix itself. To create a test project, start with the
[README](README.md).

## Set up

```bash
git clone https://github.com/martirosyan0017/qafundix-core.git
cd qafundix-core
npm ci
```

You need Node.js 22.12 or later. Checking the Mobile starter project needs 22.23.4, 24.22.1 or
26.12.1 or later (WebdriverIO's requirement).

## Project structure

```text
src/
├── core/                 Shared Core: config, environment, errors, logger, retry, waitFor, utils
├── modules/
│   ├── web/              qafundix/web      (needs @playwright/test)
│   ├── api/              qafundix/api      (needs @playwright/test)
│   ├── mobile/           qafundix/mobile   (needs webdriverio, types only)
│   └── database/         qafundix/database (needs pg)
├── cli/                  the qafundix command
│   ├── commands/         create
│   ├── generators/       copies and personalises a template
│   └── prompts/          interactive (clack) and plain prompts
└── index.ts              the main entry point: Core
templates/                the four starter projects the CLI copies
tests/                    Vitest tests: core/, modules/, cli/ (no network or services)
scripts/                  package-smoke.mjs and check-templates.mjs
examples/                 Core examples, type-checked and run against the build
docs/                     user documentation
```

Published: `dist/`, `templates/`, `README.md`, `CHANGELOG.md`, `LICENSE` and `package.json`.

Rules that keep the modules independent:

- Core never imports a module, a test framework, a browser, a driver or a database client.
- A module imports Core and its own framework only, never another module.
- Frameworks are optional `peerDependencies`; a starter project lists the one it needs.
- `npm run test:package` fails if a built entry point imports anything else.

## Commands

| Command                           | What it does                                                                                                                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                        | Runs all unit tests once.                                                                                                                                                                                               |
| `npm run test:coverage`           | Runs tests and fails below the coverage thresholds. HTML report: `coverage/index.html`.                                                                                                                                 |
| `npm run typecheck`               | Checks TypeScript types without building.                                                                                                                                                                               |
| `npm run lint`                    | ESLint.                                                                                                                                                                                                                 |
| `npm run format`                  | Rewrites files with Prettier (`format:check` only reports).                                                                                                                                                             |
| `npm run build`                   | Builds `dist/`: one file per entry point, shared Core chunks, type declarations.                                                                                                                                        |
| `npm run examples`                | Runs `examples/` against the build (`resilient-checks.ts` needs internet).                                                                                                                                              |
| `npm run validate`                | Typecheck, coverage, lint, format check, build and the examples typecheck.                                                                                                                                              |
| `npm run test:package`            | Packs and installs the package in a clean project and checks contents, imports, types, the command, isolation.                                                                                                          |
| `npm run test:templates`          | Creates every module with its default capabilities and with all of them (web also with none) and checks install, types, lint, format, dependency isolation, `npm audit`, AI files against `package.json`, and `doctor`. |
| `npm run test:templates -- --run` | Also runs `test:smoke` and `test` in the web, api and database projects (database needs `DATABASE_URL`).                                                                                                                |

Run `npm run build` before `test:package` and `test:templates`; both need network access.

## Trying the CLI locally

```bash
npm run build
npm pack                                  # creates qafundix-1.0.0.tgz
# PowerShell: $env:QAFUNDIX_PACKAGE_SPEC = "file:$PWD/qafundix-1.0.0.tgz"
export QAFUNDIX_PACKAGE_SPEC="file:$PWD/qafundix-1.0.0.tgz"
node dist/cli.js create
```

`QAFUNDIX_PACKAGE_SPEC` makes generated projects use your local build instead of the published
version. Without it they depend on `qafundix@^<version>` from npm.

## Making a change

1. Create a branch from `main`.
2. Add or update tests for every change in behaviour.
3. Update `docs/` for new public features and add an entry to [CHANGELOG.md](CHANGELOG.md).
4. Run `npm run validate`, `npm run test:package` and `npm run test:templates`.
5. Open a pull request that describes the change and any effect on existing users.

CI runs the same checks on Ubuntu and Windows with Node.js 22 and 24, and the starter projects on
Linux (with PostgreSQL) and Windows. The job names `Node <version> on <os>` and
`Starter templates` are required checks in the branch ruleset: renaming them blocks merging until
the ruleset is updated.

## Reporting issues

Open an issue at [github.com/martirosyan0017/qafundix-core/issues](https://github.com/martirosyan0017/qafundix-core/issues)
with the QAFundix version, `node -v`, your operating system, the smallest code that shows the
problem and the full error (including `code` and `metadata` of a `FrameworkError`). Remove
tokens, passwords and internal URLs first.

## Versions and releases

QAFundix follows [Semantic Versioning](https://semver.org/): patch for fixes, minor for new
features that keep existing code working, major for removed or changed public API, including
starter-project changes that break `npx qafundix create` flags.

Releases are manual, from the **Release** workflow in the Actions tab:

1. Update `version` in `package.json` and `CHANGELOG.md`, and merge to `main`.
2. Start **Release** with the same version and **publish** unticked: a dry run with every check.
3. Run it again from `main` with **publish** ticked. It needs an `NPM_TOKEN` secret in the `npm`
   environment and publishes to npmjs.com with provenance.
