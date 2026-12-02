# Troubleshooting

Start with `npm run doctor`: it checks Node.js, `ANDROID_HOME`, adb and connected devices,
Java, Xcode (macOS), the Appium drivers and your `.env`.

| Symptom                                                 | Likely cause                                                  | Fix                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Mobile configuration is invalid`                       | Missing or wrong settings                                     | `npm run check:config` lists every problem                         |
| `Could not find a connected Android device`             | Emulator not running                                          | Start it; `adb devices` must list it                               |
| `ANDROID_HOME … is not set`                             | SDK path unknown                                              | Set it to the Android SDK folder and open a new terminal           |
| `Could not find a driver for automationName 'XCUITest'` | iOS driver not installed                                      | `npm install -D appium-xcuitest-driver` (macOS only)               |
| `element (…) still not displayed after 15000ms`         | Wrong selector, or the screen is not open                     | Check the selector in Appium Inspector; check `reports/failures/`  |
| `No WebView appeared`                                   | Hybrid screen not loaded, or WebView debugging off in the app | Open the screen first; enable WebView debugging in the debug build |
| First run is very slow                                  | Appium installs helper apps on the device                     | Wait; later runs are faster                                        |

`npm audit` shows one moderate `minimatch` advisory inside `appium-uiautomator2-driver`: it is
bundled in the driver's own package and goes away when the driver is updated (`npm update
appium-uiautomator2-driver`). Do not run `npm audit fix --force`: it downgrades WebdriverIO.

Read a failure from `reports/failures/` (screenshot and screen XML) and `reports/logs/` before
changing any code.
