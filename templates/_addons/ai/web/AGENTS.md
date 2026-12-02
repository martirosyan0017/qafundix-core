# AGENTS.md: {{projectName}}

{{moduleTitle}} project: Playwright Test + TypeScript, built on QAFundix (`qafundix/web`).
Instructions for AI coding agents (Claude Code reads this through `CLAUDE.md`; Codex, Cursor
and GitHub Copilot read it directly). People are welcome to read it too.

## Rules

1. **Evidence first.** Never invent selectors, URLs, test data or expected results. Read them
   from the running app (`npx playwright codegen <url>`, `await locator.ariaSnapshot()`), the
   requirements, or existing code. If evidence is missing, stop and ask.
2. **Never weaken tests** to make them pass: no deleting tests or assertions, no `test.skip`,
   `fixme` or `.only`, no loosened expectations, no blind timeout increases.
3. **Reuse before adding.** Extend the existing page objects, components, fixtures and data.
4. **No secrets** in code, logs or commits. Read them with `env.require('NAME')`; document the
   name (never the value) in `.env.example`.
5. **Validate** with the commands under "Done means" and report the results honestly.

## Where things go

| What                                                       | Where                                              |
| ---------------------------------------------------------- | -------------------------------------------------- |
| Page object (one per page, `extends BasePage`, has `path`) | `src/pages/<name>.page.ts`                         |
| Component on several pages (`extends BaseComponent`)       | `src/components/<name>.component.ts`               |
| Register page objects as fixtures                          | `src/fixtures.ts`                                  |
| Test data                                                  | `src/data/`                                        |
| Tests (import `test`, `expect` from `src/fixtures.ts`)     | `tests/<feature>.spec.ts`                          |
| Login once, reuse the session (`USE_AUTH=true`)            | `tests/auth.setup.ts`                              |
| Settings                                                   | `.env` (git-ignored), documented in `.env.example` |

## Playwright rules

- Locators: `getByRole` > `getByLabel` > `getByText` > `getByTestId` > CSS. No XPath, no
  `nth()` unless the evidence leaves no other choice.
- Web-first assertions only (`await expect(locator).toHaveText(…)`). Never
  `page.waitForTimeout`.
- Use Playwright's own features: `page.route` for mocking, `storageState` for login,
  `toHaveScreenshot` for visual checks, `test.step` for readable reports. QAFundix does not
  replace them.
- Tags: every test `@regression`; the few fastest critical ones also `@smoke`; group with
  `@feature:<name>`; link with `@req:<id>`. Example: `test('…', { tag: ['@smoke', '@regression'] }, …)`.

## Commands

{{commands}}

Run one file: `{{runOneTest}}`. Run one test: add `-g "<title>"`.

## Workflows

Open the matching guide before the task:

{{workflows}}

More: `.qafundix/architecture.md`, `.qafundix/conventions.md`, `.qafundix/examples.md`,
`.qafundix/troubleshooting.md`.

## Done means

1. `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
2. The new or changed tests pass, run on their own and then with `npm run test:smoke`.
3. Your summary lists the commands you ran, their results, and anything you could not verify.
