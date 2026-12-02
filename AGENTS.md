# AGENTS.md: QAFundix (framework repository)

Instructions for AI coding agents working on QAFundix itself. Generated test projects have their
own `AGENTS.md` (from `templates/_addons/ai/<module>/AGENTS.md`).

## Layout

| Path                                     | What                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/core/`                              | Core: no test-framework imports, ever                                                      |
| `src/modules/<web,api,mobile,database>/` | One module each; imports only Core and its own framework                                   |
| `src/modules/shared/`                    | Code shared by modules on the same framework (web + api: Playwright)                       |
| `src/cli/`                               | The `qafundix` command: `create`, `doctor`, generator, capability catalogue (`modules.ts`) |
| `templates/<module>/`                    | Base starter projects; `templates/_addons/<capability>/` layers                            |
| `tests/`                                 | Vitest: `core/`, `modules/`, `cli/`. No network, no services                               |
| `scripts/`                               | `package-smoke.mjs` (packed package), `check-templates.mjs` (generated projects)           |
| `docs/`                                  | User documentation                                                                         |

## Rules

1. Module isolation: a module never imports another module or another framework. Frameworks are
   optional `peerDependencies`. `npm run test:package` enforces the allowed imports.
2. Do not duplicate what Playwright, WebdriverIO, node-postgres or Node already provide.
3. Backward compatibility: nothing exported may disappear or change behaviour in a minor
   version. `tests/core/exports.test.ts` lists Core's exports.
4. Secrets never reach logs, error messages or metadata. Database URLs only via
   `describeConnection` (no password).
5. Templates use only selectors, endpoints and data verified against the real example sites.
6. Every behaviour change has a test; every user-visible change has docs and a CHANGELOG entry.
7. Never weaken a test, coverage threshold or CI check to make something pass.

## Commands

| Command                           | What it does                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm test`                        | Unit tests                                                                                                      |
| `npm run validate`                | Typecheck, tests with coverage gates, lint, format check, build, examples typecheck                             |
| `npm run test:package`            | Pack, install in a clean project, check exports, types, CLI and module isolation                                |
| `npm run test:templates -- --run` | Create every module × capability combination with the CLI and test the projects (database needs `DATABASE_URL`) |

## Done means

`npm run validate`, `npm run test:package` and `npm run test:templates` pass (with `--run` when
the change touches templates), and the summary says exactly what ran and what could not run
(for example: no Android device, no PostgreSQL).
