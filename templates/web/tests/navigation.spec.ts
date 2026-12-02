import { navigationLinks } from '../src/data/navigation.js';
import { expect, test } from '../src/fixtures.js';

// One test per row of test data: add a row to cover a new link, no new test code needed.
test.describe('Main navigation', { tag: ['@feature:navigation'] }, () => {
  for (const link of navigationLinks) {
    test(`"${link.name}" opens its page`, { tag: '@regression' }, async ({ homePage, page }) => {
      await homePage.open();

      await homePage.navBar.link(link.name).click();

      await expect(page).toHaveURL(link.url);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(link.heading);
    });
  }
});
