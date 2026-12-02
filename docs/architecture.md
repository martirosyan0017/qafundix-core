# Architecture

[← Back to README](../README.md)

QAFundix is one npm package, `qafundix`, with three parts:

```text
qafundix
├── Core            import from 'qafundix'           settings, logging, errors, retry, waitFor
├── Modules         import from 'qafundix/web'        Playwright helpers
│                               'qafundix/api'        API client on Playwright's request API
│                               'qafundix/mobile'     Appium/WebdriverIO helpers
│                               'qafundix/database'   PostgreSQL helpers with a safety guard
├── CLI             npx qafundix create              copies a starter project and installs it
└── templates/      web, mobile, api, database       the starter projects
```

## Why one package

One name to install, one version to track, one changelog. A test project depends on
`qafundix` plus the frameworks of its own module, and nothing else.

## How the modules stay independent

- **Optional peer dependencies.** Playwright, WebdriverIO and `pg` are listed as optional
  `peerDependencies` of `qafundix`. npm never installs optional peers and does not warn when
  they are missing. A starter project lists the framework it needs as its own dependency.
- **Separate entry points.** The build writes one file per entry point (`index.js`, `web.js`,
  `api.js`, `mobile.js`, `database.js`, `cli.js`). Core goes into a shared chunk, so every module
  uses the same `FrameworkError` class, and a module never loads another module's file.
- **Imports are checked.** `npm run test:package` reads the built files and fails if an entry
  point imports a package outside its list: Core only `dotenv`, `pino` and `zod`; web and api
  also `@playwright/test`; database also `pg`; mobile nothing extra (it uses WebdriverIO's types
  only).
- **Installs are checked.** `npm run test:templates` creates each project with the CLI, installs
  it and fails if a package from another module appears anywhere in its dependency tree.

| Project  | Gets                                                      | Never gets                      |
| -------- | --------------------------------------------------------- | ------------------------------- |
| Web      | `@playwright/test` and its browsers                       | Appium, WebdriverIO, `pg`       |
| API      | `@playwright/test` (no browsers), `zod`                   | Appium, WebdriverIO, `pg`       |
| Mobile   | WebdriverIO, Appium, UiAutomator2 and/or XCUITest drivers | Playwright, `pg`                |
| Database | `pg`, `tsx`                                               | Playwright, Appium, WebdriverIO |

## What lives where

- **Core** has no test-framework code. It reads settings, logs without secrets, defines error
  codes and retries. It works in any Node.js project.
- **Modules** add only what the frameworks do not already do: settings from `.env`, safe
  logging, status and schema checks, platform selectors, a database safety guard. Playwright
  fixtures, WebdriverIO hooks and Node's test runner are used as they are.
- **Templates** are plain projects that a user owns after creation. They hold the example tests,
  page or screen objects and CI workflows, and are meant to be edited.
- **The CLI** only copies a template, writes the project name and the `qafundix` version, creates
  `.env` from `.env.example` and runs the package manager's install. It never overwrites files.

## Templates and capabilities

```text
templates/
├── web/ mobile/ api/ database/          base project per module (always copied)
└── _addons/<capability>/
    ├── _shared/                          files every module gets with this capability
    ├── <module>/                         files for one module (may replace a base file)
    └── _workflows/ (ai only)             workflows; front matter `modules: [...]` filters them
```

`create` copies the base template, then the layers of each chosen capability, then adds the
capability's packages and scripts (declared in `src/cli/modules.ts`). With the `ai` capability it
generates `.qafundix/project.json` and `.qafundix/commands.md` from the final `package.json` and
fills the `{{commands}}` / `{{workflows}}` tables in `AGENTS.md`, so the AI instructions never
list a command that does not exist. `npm run test:templates` creates every module with its
default capabilities and with all of them, and checks exactly that.

## Extension points

| To add                  | Where                                                                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A capability (add-on)   | an entry in `CAPABILITIES` (`src/cli/modules.ts`) and files in `templates/_addons/<id>/`                                                                                                                                 |
| A module                | `src/modules/<name>/` with its framework as an optional peer, an entry point in `package.json` `exports` and `tsup.config.ts`, a template, an entry in `MODULES`, and its allowed imports in `scripts/package-smoke.mjs` |
| A database engine       | a pool adapter implementing `PoolLike`, as a separate entry point with its driver as an optional peer                                                                                                                    |
| A mobile cloud provider | capabilities in `config/devices.json` plus the provider's WebdriverIO service in the template                                                                                                                            |
| An AI workflow          | a Markdown file in `templates/_addons/ai/_workflows/` with `modules:` front matter and a "Validate" section                                                                                                              |

## Versions

QAFundix follows Semantic Versioning. Removing or changing anything exported from `qafundix` or a
module, or a CLI flag, is a major version. A test lists Core's public exports and fails when one
disappears.
