# Getting started

[← Back to README](../README.md)

## 1. Check Node.js

```bash
node -v
```

| What you want to do                           | Minimum Node.js             |
| --------------------------------------------- | --------------------------- |
| Create and run Web, API or Database projects  | 22.12                       |
| Create and run Mobile projects                | 22.23.4, 24.22.1 or 26.12.1 |
| Use Core with `require()` (CommonJS projects) | 22.12                       |

The simplest choice is the latest Node.js 24 LTS from [nodejs.org](https://nodejs.org/).

## 2. Create a project

Open a terminal in the folder where the project should go and run:

```bash
npx qafundix create
```

Pick a module with the arrow keys, give the project a name and confirm the folder. QAFundix
copies the starter project, installs its dependencies and prints the next steps. No token, no
cloning and no manual framework setup.

## 3. Run the tests

```bash
cd my-web-tests
npm test
```

What each module needs before `npm test` works:

| Module   | Needs                                                                                   |
| -------- | --------------------------------------------------------------------------------------- |
| Web      | Nothing else: Chromium is downloaded during install                                     |
| API      | Nothing else; the examples call a free public test API                                  |
| Database | A PostgreSQL test database: `npm run db:up` starts one with Docker                      |
| Mobile   | An Android emulator or device (Android Studio), or an iOS simulator on a Mac with Xcode |

## 4. Make it yours

Every project has a README that explains its folders, settings and reports. In short:

- Settings live in `.env` (copied from `.env.example`, ignored by git). Put real passwords and
  tokens there, never in code.
- Replace the example page objects, clients or screens with your own, next to the examples.
- Push the project to GitHub: the included workflow runs the tests on every push.

## Next

- [CLI options](cli.md), including creating projects in CI without questions
- Module guides: [Web](web-automation.md) · [Mobile](mobile-automation.md) · [API](api-automation.md) · [Database](database-automation.md)
- Core reference: [Configuration](configuration.md) · [Logging](logging.md) · [Retry and waitFor](retry.md) · [Errors](errors.md)
