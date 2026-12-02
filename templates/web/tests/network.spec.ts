import { expect, test } from '../src/fixtures.js';

// Playwright's page.route intercepts requests: answer them yourself (mock) or block them.
test.describe('Network control', { tag: ['@feature:network'] }, () => {
  test(
    'a mocked response is shown instead of the real one',
    { tag: '@regression' },
    async ({ page }) => {
      await page.route('**/qafundix-mock', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<h1>Maintenance</h1>' }),
      );

      await page.goto('/qafundix-mock');

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Maintenance');
    },
  );

  test(
    'the page still works without images',
    { tag: '@regression' },
    async ({ homePage, page }) => {
      const blocked: string[] = [];
      await page.route(/\.(png|jpe?g|svg|webp)$/, (route) => {
        blocked.push(route.request().url());
        return route.abort();
      });

      await homePage.open();

      await expect(homePage.heading).toBeVisible();
      expect(blocked.length).toBeGreaterThan(0);
    },
  );
});
