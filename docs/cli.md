# The qafundix command

[← Back to README](../README.md)

```text
npx qafundix create [project-name] [options]
npx qafundix doctor [--module <name>]
npx qafundix --help
npx qafundix --version
```

## create

Creates a project from one of the four starter templates, adds the capabilities you choose and
installs the dependencies.

| Option                      | Meaning                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| `-m, --module <name>`       | `web`, `mobile`, `api` or `database`                                      |
| `-d, --directory <path>`    | Folder to create. Default: `./<project-name>`                             |
| `-p, --platform <name>`     | Mobile only: `android` (default), `ios` or `both`                         |
| `-c, --capabilities <list>` | Comma-separated capabilities (below). `""` for none                       |
| `--package-manager <name>`  | `npm`, `pnpm`, `yarn` or `bun`. Default: the one that started the command |
| `--no-install`              | Create the files only; run `npm install` yourself later                   |
| `-y, --yes`                 | Ask nothing: use the options given and the defaults for the rest          |

In a terminal, anything you leave out is asked interactively. In CI (when `CI` is set), in a
pipe, or with `--yes`, nothing is asked: `--module` is required and the other values use their
defaults (`my-<module>-tests` as the name, `ai,github-actions` as capabilities).

## Capabilities

Only the chosen capabilities add files and packages.

| Capability       | Modules | Default | Adds                                                                        |
| ---------------- | ------- | ------- | --------------------------------------------------------------------------- |
| `ai`             | all     | on      | `AGENTS.md`, `CLAUDE.md`, `.qafundix/` ([guide](ai-agents.md)); no packages |
| `github-actions` | all     | on      | `.github/workflows/tests.yml`: PR smoke, nightly regression; no packages    |
| `accessibility`  | web     | off     | `tests/accessibility.spec.ts`; `@axe-core/playwright`                       |
| `visual`         | web     | off     | `tests/visual.spec.ts`, `test:visual:update`; no packages (built-in)        |
| `contract`       | api     | off     | `src/contracts/`, `tests/contract.spec.ts`; `ajv`                           |
| `test-data`      | all     | off     | Faker-based data builders; `@faker-js/faker`                                |

## What it creates

```text
my-web-tests/
├── .env               your settings, copied from .env.example (ignored by git)
├── .env.example       every setting, with comments
├── .gitignore
├── README.md          how to run, configure and extend this project
├── package.json       only this module's dependencies, plus "qafundix"
├── tsconfig.json, eslint.config.js, .prettierrc
├── src/ or tests/     the starter code: page objects, clients, screens or database helpers
├── AGENTS.md, CLAUDE.md, .qafundix/     with the ai capability
└── .github/workflows/tests.yml          with the github-actions capability
```

Every project has the same scripts: `test`, `test:smoke`, `test:regression`, `test:debug`,
`typecheck`, `lint`, `format`, `format:check`, `doctor`, plus module extras (`report`,
`test:headed`, `check:config`, `drivers`, `db:up`, `db:down`).

The project name must be a valid npm package name: lowercase letters, digits, `.`, `_` and `-`,
starting with a letter or digit.

## doctor

Run it in a project folder (`npm run doctor`, or `npx qafundix doctor`). It detects the module from
`.qafundix/project.json` or the dependencies (or use `--module`) and checks:

| Module   | Checks                                                                                       |
| -------- | -------------------------------------------------------------------------------------------- |
| all      | Node.js version, `node_modules`, `.env` exists and has every setting of `.env.example`       |
| web      | the browsers in `BROWSERS` are downloaded, `BASE_URL` answers                                |
| api      | `API_BASE_URL` answers                                                                       |
| mobile   | settings valid, `ANDROID_HOME`, adb and connected devices, Java, Xcode (iOS), Appium drivers |
| database | `DATABASE_URL` set, the safety guard passes, PostgreSQL answers, Docker (for `db:up`)        |

Each problem comes with the exact fix. Exit code 1 when anything must be fixed, 0 otherwise.
Values from `.env` (passwords, tokens) are never printed.

## report

```bash
npx qafundix report            # where the latest dashboard is
npx qafundix report --open     # open it in the default browser (also: npm run dashboard)
npx qafundix report --junit reports/junit --module mobile --open
```

Prints the path of `reports/qafundix/latest/index.html`. With `--junit` (a file or a folder) it first builds
the dashboard from JUnit XML, for any test runner. Exit code 1 when there is no dashboard or no
JUnit file yet. See [Test execution dashboard](dashboard.md).

## Safety

- Existing files are never overwritten. A folder that exists must be empty.
- If creating fails half way, a folder the command created is removed again; a folder that
  existed before is left as it was.
- If installing fails, the files stay and the command tells you to run `npm install` yourself.
- `Ctrl+C` or `Esc` during a question stops without creating anything (exit code 130).

## Exit codes

| Code | Meaning                                                                            |
| ---- | ---------------------------------------------------------------------------------- |
| 0    | Project created (and installed, unless `--no-install`); doctor found no problem    |
| 1    | Invalid input, folder not empty, dependencies not installed, doctor found problems |
| 130  | Cancelled                                                                          |

## Examples

```bash
# Interactive
npx qafundix create

# CI: an API project with contract checks in tests/api, installed with pnpm
npx qafundix create api-tests --module api --capabilities ai,github-actions,contract --directory tests/api --package-manager pnpm --yes

# Android and iOS drivers, files only, no AI files or CI
npx qafundix create app-tests --module mobile --platform both --capabilities "" --no-install --yes

# What is missing on this machine?
npx qafundix doctor
```
