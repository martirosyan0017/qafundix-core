# {{projectName}}

Mobile app tests with [Appium](https://appium.io), [WebdriverIO](https://webdriver.io), Mocha and
[QAFundix](https://github.com/martirosyan0017/qafundix-core).

## What you need

Mobile tests drive a real emulator, simulator or device; npm cannot install those for you.

**Android (Windows, macOS, Linux)**

1. Install [Android Studio](https://developer.android.com/studio). It includes the Android SDK
   and Java.
2. Set `ANDROID_HOME` to the SDK folder and add `platform-tools` to `PATH`.
3. Create an emulator in Android Studio (Device Manager) and start it.
4. Check that it is visible: `adb devices`.

**iOS (macOS only)**

1. Install Xcode and open it once to finish setup.
2. Install the iOS driver if you did not choose iOS when creating the project:
   `npm install -D appium-xcuitest-driver`
3. Set `PLATFORM=iOS` and `DEVICE_NAME` (for example `iPhone 16`) in `.env`.

## Run

```bash
npm install
npm run doctor         # checks Node.js, Android SDK / Xcode, devices, drivers and .env, with fixes
npm run check:config   # checks .env without a device
npm run test:smoke     # starts Appium and runs the @smoke tests on your device
npm test               # every test
```

Also: `npm run test:regression`, `npm run test:debug` (verbose WebdriverIO logs),
`npm run drivers`, `npm run typecheck`, `npm run lint`, `npm run format`.

The example test opens the built-in Settings app, so it works on a fresh emulator without
installing anything.

## Settings

Settings live in `.env` (created from `.env.example`; git ignores it):

| Variable                       | Meaning                                                 |
| ------------------------------ | ------------------------------------------------------- |
| `PLATFORM`                     | Android (default) or iOS                                |
| `DEVICE_NAME`                  | Emulator, simulator or device name (required)           |
| `PLATFORM_VERSION`, `UDID`     | Optional, to pick one device when several are connected |
| `APP_PATH`                     | Your .apk, .app or .ipa file                            |
| `APP_PACKAGE` + `APP_ACTIVITY` | Android: an app that is already installed               |
| `BUNDLE_ID`                    | iOS: an app that is already installed                   |
| `NO_RESET`                     | true keeps app data between sessions                    |
| `AUTO_GRANT_PERMISSIONS`       | true grants Android permissions / accepts iOS alerts    |
| `DEVICES`                      | Several devices from `config/devices.json`, in parallel |
| `LOG_LEVEL`                    | info (default), debug, …                                |

To test your own app, set `APP_PATH` (for example `./apps/app-debug.apk`) and remove the
`APP_PACKAGE` / `APP_ACTIVITY` lines.

## Project layout

```
wdio.conf.ts             WebdriverIO + Appium settings, reports, screenshots on failure
config/devices.json      named devices for DEVICES=…
tests/screens/           screen objects: one class per screen, with its selectors and actions
tests/specs/             the tests (tags in titles: @smoke, @regression)
scripts/check-config.ts  validates .env without a device
```

Helpers from `qafundix/mobile`: `swipe`, `openDeepLink`, `switchToWebView`, `switchToNative`,
`restartApp`. WebdriverIO's own `longPress` and `scrollIntoView` work as usual.

## Write a test

1. Add a screen object in `tests/screens/` that extends `BaseScreen` from `qafundix/mobile`.
   Use `this.select({ android: '…', ios: '…' })` when the platforms differ.
2. Prefer accessibility ids (`~login-button`): fast, stable and the same on both platforms.
3. Use it from a spec in `tests/specs/`.

## Reports

- QAFundix dashboard in `reports/qafundix/latest/index.html` (`npm run dashboard`), built after every run
  from the JUnit files and failure screenshots; earlier runs stay in `reports/qafundix/runs/`
- Console output from the spec reporter
- JUnit XML in `reports/junit/` (for CI dashboards)
- Appium and WebdriverIO logs in `reports/logs/`
- Screenshot and screen XML of each failed test in `reports/failures/`

Your own logo and colours on the dashboard: put `logo.svg` and `favicon.svg` in `branding/`, or see
[dashboard branding](https://github.com/martirosyan0017/qafundix-core/blob/main/docs/dashboard.md#branding-and-settings).

## Troubleshooting

Run `npm run doctor` first.

- **`DEVICE_NAME is required`**: `npm run check:config` lists every missing setting.
- **`Could not find a connected Android device`**: start the emulator first; `adb devices`
  must list it.
- **`ANDROID_HOME is not set`**: set it to your SDK folder and open a new terminal.
- **Slow first run**: Appium installs helper apps on the device the first time.
