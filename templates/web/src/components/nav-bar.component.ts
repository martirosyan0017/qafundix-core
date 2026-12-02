import type { Locator } from '@playwright/test';
import { BaseComponent } from 'qafundix/web';

/**
 * The site's main navigation. It appears on every page, so it is a component, not a page:
 * pages create it from their own `page` and reuse its locators.
 */
export class NavBar extends BaseComponent {
  /** A top-level link by its visible name, e.g. "Docs" or "API". */
  link(name: string): Locator {
    return this.root.getByRole('link', { name, exact: true });
  }
}
