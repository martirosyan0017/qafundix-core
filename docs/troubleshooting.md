# Troubleshooting

[← Back to README](../README.md)

Module-specific problems are at the end of each guide: [Web](web-automation.md#problems) ·
[Mobile](mobile-automation.md#problems) · [API](api-automation.md#problems) ·
[Database](database-automation.md#problems).

## Creating a project

| Symptom                           | Fix                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `already exists and is not empty` | Choose another folder with `--directory`. QAFundix never overwrites files.                                    |
| `Invalid project name`            | Use lowercase letters, digits, `.`, `_` and `-`, starting with a letter or digit.                             |
| `Choose a module with --module`   | In CI or a pipe nothing is asked; pass `--module web` (or mobile, api, database).                             |
| `Installing dependencies failed`  | The files are in place. Fix the network or proxy, then run `npm install` in the project folder.               |
| `npm warn install-scripts ...`    | Newer npm versions ask you to approve some packages' install scripts. The starter projects work without them. |
| `npm warn EBADENGINE`             | Upgrade Node.js: 22.12+ (Mobile: 22.23.4+, 24.22.1+ or 26.12.1+).                                             |
| Old version created               | `npx` caches packages: run `npx qafundix@latest create`.                                                      |

## Node.js and TypeScript

| Symptom                                                     | Fix                                                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `ERR_PACKAGE_PATH_NOT_EXPORTED` or `require() of ES Module` | CommonJS `require()` needs Node.js 22.12+. Upgrade, or set `"type": "module"` in `package.json`.      |
| `Cannot find package '@playwright/test'` (or `pg`)          | You imported a module without its framework: `npm install -D @playwright/test` (or `npm install pg`). |
| `Cannot find name 'NodeJS'`                                 | `npm install -D @types/node`                                                                          |
| `ConfigLoader.load` rejects a Zod schema                    | The schema comes from Zod 3: `npm install zod@4`.                                                     |

## Settings and environment variables

| Symptom                          | Fix                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `.env` values are ignored        | Run from the folder that contains `.env`. Shell and CI variables always win over `.env`.                   |
| `Unsupported NODE_ENV value: qa` | `NODE_ENV` accepts `development`, `staging`, `production` or `test`. Put other names in your own variable. |
| `MISSING_ENVIRONMENT_VARIABLE`   | Add the named variable to `.env`, the shell or CI.                                                         |
| `INVALID_ENVIRONMENT_VARIABLE`   | The message names the variable and the expected format; the value itself is never printed.                 |
| `LOG_LEVEL must be one of ...`   | Use `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                                        |

## Still stuck?

Open an issue at [github.com/martirosyan0017/qafundix-core/issues](https://github.com/martirosyan0017/qafundix-core/issues)
with `npx qafundix --version`, `node -v`, your operating system, the command you ran and the full
error. Remove tokens, passwords and internal URLs first.
