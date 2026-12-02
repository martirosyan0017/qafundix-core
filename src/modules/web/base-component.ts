import type { Locator } from '@playwright/test';

/**
 * Base class for component objects: a part of the UI that appears on several pages, such as a
 * navigation bar, a date picker or a product card. All locators are scoped to `root`, so the
 * same component class works wherever the component is rendered.
 *
 * ```ts
 * class NavBar extends BaseComponent {
 *   readonly docsLink = this.root.getByRole('link', { name: 'Docs', exact: true });
 * }
 * const nav = new NavBar(page.getByRole('navigation', { name: 'Main' }));
 * ```
 */
export abstract class BaseComponent {
  constructor(readonly root: Locator) {}

  /** Waits until the component is visible. */
  async waitUntilVisible(): Promise<this> {
    await this.root.waitFor({ state: 'visible' });
    return this;
  }
}
