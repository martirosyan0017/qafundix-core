import { test as base } from 'qafundix/web';
import { DocsPage } from './pages/docs.page.js';
import { HomePage } from './pages/home.page.js';

interface Pages {
  homePage: HomePage;
  docsPage: DocsPage;
}

/**
 * Tests import `test` and `expect` from here. Besides Playwright's fixtures (`page`, …) and
 * QAFundix's (`env`, `logger`), every page object is available by name.
 */
export const test = base.extend<Pages>({
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  docsPage: async ({ page }, use) => {
    await use(new DocsPage(page));
  },
});

export { expect } from 'qafundix/web';
