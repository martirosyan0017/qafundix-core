# AGENTS.md: {{projectName}}

{{moduleTitle}} project: WebdriverIO + Appium + Mocha + TypeScript, built on QAFundix
(`qafundix/mobile`). Instructions for AI coding agents (Claude Code reads this through
`CLAUDE.md`; Codex, Cursor and GitHub Copilot read it directly).

## Rules

1. **Evidence first.** Never invent selectors, accessibility ids, screens, deep links or
   expected results. Read them from the app (Appium Inspector, `await driver.getPageSource()`),
   the requirements, or existing screen objects. If evidence is missing, stop and ask.
2. **Never weaken tests** to make them pass: no deleting tests or assertions, no `it.skip` or
   `.only`, no loosened expectations, no blind timeout increases.
3. **Reuse before adding.** Extend the existing screen objects and helpers.
4. **No secrets** in code, logs or commits. Credentials come from `.env`.
5. **Validate** with the commands under "Done means". Tests need a running emulator, simulator
   or device: if none is available, say so; never claim device results you did not get.

## Where things go

| What                                                 | Where                                              |
| ---------------------------------------------------- | -------------------------------------------------- |
| Screen object (one per screen, `extends BaseScreen`) | `tests/screens/<name>.screen.ts`                   |
| Specs (Mocha `describe`/`it`, tags in titles)        | `tests/specs/<feature>.spec.ts`                    |
| Devices for parallel runs                            | `config/devices.json` (pick with `DEVICES=`)       |
| WebdriverIO and Appium settings                      | `wdio.conf.ts`                                     |
| Settings                                             | `.env` (git-ignored), documented in `.env.example` |

## Mobile rules

- Selectors: accessibility id (`~login`) > resource-id / name > UiAutomator / class chain.
  No absolute XPath. Use `this.select({ android, ios })` when platforms differ.
- Interact through `BaseScreen` (`tap`, `type`, `textOf`): they wait first. No `browser.pause`.
- Use WebdriverIO's own commands (`longPress`, `scrollIntoView`, `getContexts`) and QAFundix
  helpers for the rest: `swipe`, `openDeepLink`, `switchToWebView`, `switchToNative`, `restartApp`.
- Tags in titles: every test `@regression`; the fastest critical ones also `@smoke`; group with
  `@feature:<name>` on the `describe`.

## Commands

{{commands}}

Run one file: `{{runOneTest}}`.

## Workflows

Open the matching guide before the task:

{{workflows}}

More: `.qafundix/architecture.md`, `.qafundix/conventions.md`, `.qafundix/examples.md`,
`.qafundix/troubleshooting.md`.

## Done means

1. `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm run check:config` pass.
2. With a device available: the new or changed specs pass on their own, then `npm run test:smoke`.
3. Your summary lists the commands you ran, the device used, and what you could not verify.
