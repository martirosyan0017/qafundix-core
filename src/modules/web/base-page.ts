import type { Page } from '@playwright/test';

/**
 * Small base class for page objects. A page object keeps the locators and actions of one page
 * in one place, so tests read like user steps and a UI change is fixed in one file.
 *
 * ```ts
 * class LoginPage extends BasePage {
 *   readonly path = '/login';
 *   readonly email = this.page.getByLabel('Email');
 *   override async waitUntilReady() {
 *     await this.email.waitFor();
 *   }
 * }
 * ```
 */
export abstract class BasePage {
  /** Path relative to `baseURL` that `open()` visits. */
  abstract readonly path: string;

  constructor(protected readonly page: Page) {}

  /** Opens the page and waits until it is ready. */
  async open(): Promise<this> {
    await this.page.goto(this.path);
    await this.waitUntilReady();
    return this;
  }

  /** Override to wait for the element that shows the page is usable. */
  async waitUntilReady(): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded');
  }
}
