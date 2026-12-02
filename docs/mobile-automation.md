# Mobile automation: Appium + WebdriverIO

[← Back to README](../README.md)

## Create the project

```bash
npx qafundix create my-app-tests --module mobile            # asks: Android, iOS or both
cd my-app-tests
npm run check:config     # checks .env, no device needed
npm test                 # needs a running emulator, simulator or device
```

Installs: `qafundix`, WebdriverIO (CLI, local runner, Mocha, spec and JUnit reporters, Appium
service), Appium, the UiAutomator2 driver (Android) and/or the XCUITest driver (iOS), TypeScript,
ESLint, Prettier. Nothing from Playwright or Database.

Node.js 22.23.4, 24.22.1 or 26.12.1 or newer is required by WebdriverIO.

## What npm cannot install for you

| Platform | Needs                                                                                |
| -------- | ------------------------------------------------------------------------------------ |
| Android  | Android Studio (SDK + Java), `ANDROID_HOME` set, an emulator running (`adb devices`) |
| iOS      | A Mac with Xcode, a simulator or a provisioned device                                |

The generated README walks through both.

## What `qafundix/mobile` gives you

```ts
// wdio.conf.ts (generated)
import { mobileCapabilities, saveFailureArtifacts } from 'qafundix/mobile';

capabilities: [mobileCapabilities()],
async afterTest(test, _context, { passed }) {
  if (!passed) await saveFailureArtifacts(browser, test.title);
},
```

`mobileCapabilities()` builds Appium capabilities from `.env` (`PLATFORM`, `DEVICE_NAME`,
`APP_PATH` or `APP_PACKAGE`/`APP_ACTIVITY` or `BUNDLE_ID`, `PLATFORM_VERSION`, `UDID`,
`NO_RESET`, `NEW_COMMAND_TIMEOUT`). When something is wrong it lists every problem at once
(`MOBILE_CONFIG_INVALID`) instead of failing later inside Appium.

```ts
// tests/screens/login.screen.ts
import { BaseScreen } from 'qafundix/mobile';

export class LoginScreen extends BaseScreen {
  readonly email = this.select({ android: '~email', ios: '~Email' });
  readonly submit = '~log-in';
  protected readonly readySelector = this.email;

  async logIn(email: string) {
    await this.type(this.email, email);
    await this.tap(this.submit);
  }
}
```

```ts
// tests/specs/login.spec.ts
import { browser } from '@wdio/globals';
import { LoginScreen } from '../screens/login.screen.js';

describe('Login', () => {
  it('shows the login screen', async () => {
    await new LoginScreen(browser).waitUntilOpen();
  });
});
```

`BaseScreen` waits for elements before tapping or typing, and `select` picks the Android or iOS
selector for the running session. Prefer accessibility ids (`~id`).

## Gestures, deep links, WebViews, app lifecycle

WebdriverIO already has `longPress`, `scrollIntoView`, `getContexts` and `switchContext`; QAFundix
adds only what needs platform-specific arguments:

```ts
import { openDeepLink, restartApp, swipe, switchToNative, switchToWebView } from 'qafundix/mobile';

await swipe(browser, 'up'); // W3C touch action, middle of the screen
await openDeepLink(browser, 'shop://orders/42', 'com.shop');
await switchToWebView(browser, { url: /checkout/ }); // waits until a WebView exists
await switchToNative(browser);
await restartApp(browser, 'com.shop'); // terminate + activate
```

Permissions: `AUTO_GRANT_PERMISSIONS=true` grants Android runtime permissions at install and
accepts iOS permission alerts.

## Several devices

`config/devices.json` names devices; `DEVICES=pixel-8,iphone-16` runs every spec on all of them
in parallel (`deviceCapabilities()` in `wdio.conf.ts`). Each entry only lists what differs from
`.env`:

```json
{ "pixel-8": { "DEVICE_NAME": "Pixel 8", "UDID": "emulator-5554" } }
```

## Tags and CI

Tags go in titles (`it('logs in @smoke @regression', …)`); `npm run test:smoke` uses Mocha's
`--grep`. The GitHub Actions add-on runs code checks and `check:config` on every pull request and
the tests on an Android emulator nightly or on demand.

## Reports

Console (spec reporter), JUnit XML in `reports/junit/`, Appium and WebdriverIO logs in
`reports/logs/`, and a screenshot plus screen XML for each failure in `reports/failures/`.

## Problems

| Symptom                                                 | Fix                                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `Mobile configuration is invalid`                       | Run `npm run check:config`; it lists every missing or wrong setting             |
| `Could not find a connected Android device`             | Start the emulator first; `adb devices` must list it                            |
| `ANDROID_HOME ... is not set`                           | Set it to the SDK folder (Android Studio → SDK Manager) and reopen the terminal |
| `Could not find a driver for automationName 'XCUITest'` | `npm install -D appium-xcuitest-driver` (macOS only)                            |
| `EBADENGINE` for `@wdio/*`                              | Upgrade Node.js to 22.23.4, 24.22.1 or 26.12.1 or newer                         |
