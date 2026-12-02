import { homePage, navigationLinks } from '../src/data/navigation.js';
import { expect, test } from '../src/fixtures.js';

test.describe('Home page', { tag: ['@feature:home'] }, () => {
  test(
    'shows the main heading',
    { tag: ['@smoke', '@regression'] },
    async ({ homePage: home, page, logger }) => {
      await home.open();
      logger.info('Home page opened', { url: page.url() });

      await expect(page).toHaveTitle(homePage.titlePattern);
      await expect(home.heading).toBeVisible();
    },
  );

  test(
    '"Get started" opens the documentation',
    { tag: '@regression' },
    async ({ homePage: home, docsPage, page }) => {
      await home.open();
      await home.openGetStarted();

      const docs = navigationLinks[0];
      await expect(page).toHaveURL(docs.url);
      await expect(docsPage.heading).toHaveText(docs.heading);
    },
  );
});
