import { BaseScreen } from 'qafundix/mobile';

/**
 * The device's Settings app. A screen object keeps selectors in one place; `select` picks the
 * Android or iOS selector for the current session.
 */
export class SettingsScreen extends BaseScreen {
  protected readonly readySelector = this.select({
    // Any element that belongs to the Settings app.
    android: 'android=new UiSelector().packageName("com.android.settings")',
    ios: '-ios class chain:**/XCUIElementTypeApplication[`name == "Settings"`]',
  });

  /** True when Settings is the app in the foreground. */
  async isInForeground(appId: string): Promise<boolean> {
    // 4 = running in foreground (Appium's app state codes)
    return (await this.driver.queryAppState(appId)) === 4;
  }
}
