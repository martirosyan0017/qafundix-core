import type { Browser } from 'webdriverio';

/** One selector per platform, for screens that look the same but are built differently. */
export interface PlatformSelectors {
  android: string;
  ios: string;
}

/**
 * Small base class for screen objects (the mobile version of page objects). A screen object
 * keeps the selectors and actions of one screen in one place.
 *
 * ```ts
 * class LoginScreen extends BaseScreen {
 *   readonly email = this.select({ android: '~email', ios: '~Email' });
 *   protected readonly readySelector = this.email;
 *   async logIn(email: string) {
 *     await this.type(this.email, email);
 *   }
 * }
 * ```
 * Prefer accessibility ids (`~id`): they are fast and work on both platforms.
 */
export abstract class BaseScreen {
  /** Selector of the element that shows the screen is open. */
  protected abstract readonly readySelector: string;

  constructor(
    protected readonly driver: Browser,
    /** Default wait in milliseconds for elements on this screen. */
    protected readonly timeoutMs = 15_000,
  ) {}

  /** Picks the selector for the platform of the current session. */
  protected select(selectors: PlatformSelectors): string {
    return this.driver.isIOS ? selectors.ios : selectors.android;
  }

  /** Waits until the screen is open. */
  async waitUntilOpen(): Promise<this> {
    await this.driver.$(this.readySelector).waitForDisplayed({ timeout: this.timeoutMs });
    return this;
  }

  /** Returns true when the screen is open, without failing the test. */
  async isOpen(): Promise<boolean> {
    return this.driver.$(this.readySelector).isDisplayed();
  }

  protected async tap(selector: string): Promise<void> {
    const element = this.driver.$(selector);
    await element.waitForDisplayed({ timeout: this.timeoutMs });
    await element.click();
  }

  protected async type(selector: string, value: string): Promise<void> {
    const element = this.driver.$(selector);
    await element.waitForDisplayed({ timeout: this.timeoutMs });
    await element.setValue(value);
  }

  protected async textOf(selector: string): Promise<string> {
    const element = this.driver.$(selector);
    await element.waitForDisplayed({ timeout: this.timeoutMs });
    return element.getText();
  }
}
