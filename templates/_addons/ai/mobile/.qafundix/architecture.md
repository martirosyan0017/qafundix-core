# Architecture

```text
tests/specs/*.spec.ts ──uses──▶ tests/screens/*.screen.ts ──extends──▶ BaseScreen (qafundix/mobile)
        │                                 │
        │                                 └── selectors per platform via this.select({ android, ios })
        └── global `browser` from @wdio/globals
wdio.conf.ts ── deviceCapabilities() from qafundix/mobile: .env + config/devices.json
             └── Appium server started by @wdio/appium-service for each run
```

| Layer                 | Responsibility                       | Must not              |
| --------------------- | ------------------------------------ | --------------------- |
| Specs                 | Behaviour and assertions             | Contain raw selectors |
| Screen objects        | Selectors and actions for one screen | Assert business rules |
| `wdio.conf.ts`        | Devices, services, reporters, hooks  | Hold test logic       |
| `config/devices.json` | Named devices for parallel runs      | Hold secrets          |

## Devices

`deviceCapabilities()` builds Appium capabilities from `.env` and reports every problem at once.
`DEVICES=a,b` runs on several devices from `config/devices.json` in parallel
(`maxInstances` = number of devices). Android uses UiAutomator2, iOS uses XCUITest (macOS only).

## Reports and diagnostics

| Output                                  | Where               |
| --------------------------------------- | ------------------- |
| Console                                 | spec reporter       |
| JUnit XML                               | `reports/junit/`    |
| Appium and WebdriverIO logs             | `reports/logs/`     |
| Screenshot + screen XML of each failure | `reports/failures/` |

## What QAFundix adds, and what it leaves to WebdriverIO

QAFundix adds capabilities from `.env`, `BaseScreen` (waits before acting), `swipe`,
`openDeepLink`, `switchToWebView`/`switchToNative`, `restartApp`, failure artifacts. Element
commands, `longPress`, `scrollIntoView`, contexts, sessions and reporting are WebdriverIO's.
