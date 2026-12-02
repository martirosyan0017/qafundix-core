# Supported versions and limitations

[← Back to README](../README.md)

## Runtime

| Part                             | Supported                                  | Tested in CI                     |
| -------------------------------- | ------------------------------------------ | -------------------------------- |
| Core, CLI, Web, API, Database    | Node.js 22.12+                             | Node.js 22 and 24                |
| Mobile projects                  | Node.js 22.23.4+, 24.22.1+ or 26.12.1+     | Node.js 22 (Linux), 24 (Windows) |
| Operating systems                | Windows, macOS, Linux                      | Ubuntu and Windows               |
| Module system                    | ES modules; CommonJS `require()` on 22.12+ | Both                             |
| TypeScript in generated projects | 6.0                                        | 6.0                              |

## Frameworks (optional peer dependencies)

| Module              | Needs                    | Starter project uses |
| ------------------- | ------------------------ | -------------------- |
| `qafundix/web`      | `@playwright/test` 1.50+ | 1.65                 |
| `qafundix/api`      | `@playwright/test` 1.50+ | 1.65                 |
| `qafundix/mobile`   | `webdriverio` 9+         | 10.2, Appium 4       |
| `qafundix/database` | `pg` 8.11+               | 8.23, PostgreSQL 14+ |

## Optional capabilities

| Capability    | Package                | Version |
| ------------- | ---------------------- | ------- |
| accessibility | `@axe-core/playwright` | 4.14    |
| contract      | `ajv`                  | 8.20    |
| test-data     | `@faker-js/faker`      | 10.6    |

`ai`, `github-actions` and `visual` add no packages.

## AI coding agents

`AGENTS.md` is read natively by OpenAI Codex, Cursor, GitHub Copilot's coding agent, Gemini CLI,
Jules, Windsurf and others listed at [agents.md](https://agents.md); Claude Code reads it
through `CLAUDE.md` (`@AGENTS.md`). The instructions are plain Markdown, so any agent that can
read project files can follow them.

## Limitations

- **Mobile tests need hardware.** An Android emulator or device, or an iOS simulator or device
  on a Mac with Xcode. QAFundix validates the configuration without one (`npm run check:config`),
  but cannot run the tests without one. iOS is supported only on macOS.
- **Database module: PostgreSQL only.** Other databases can use Core directly with their own
  driver.
- **Generated projects use TypeScript 6.0,** because `typescript-eslint` does not support
  TypeScript 7 yet.
- **The CLI creates projects; it does not update them.** Starter-project changes in later
  QAFundix versions are described in the changelog for you to copy if you want them.
- **The example tests call public sites** (playwright.dev and JSONPlaceholder). Replace them with
  your own application before relying on the results.
- **Mobile helpers are unit tested, not device tested.** `swipe`, `openDeepLink`,
  `switchToWebView`, `restartApp` and multi-device runs are checked against a simulated driver
  and the WebdriverIO configuration; running them on a real emulator or device is the next step.
- **One known upstream advisory in Mobile projects.** `npm audit` reports two moderate `minimatch`
  advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) for the copy bundled inside
  `appium-uiautomator2-driver`. Bundled dependencies
  cannot be overridden by npm; it disappears when the driver updates. QAFundix's template check
  fails on any other advisory.
- **The accessibility example accepts one known issue of the demo site** (`label-content-name-mismatch`
  on playwright.dev, recorded 2026-11-29) and fails on new ones. Start with an empty list for your
  own application.
- **Visual baselines are per browser and operating system.** Create and update them on the
  machine type that runs the tests (for example in CI).
