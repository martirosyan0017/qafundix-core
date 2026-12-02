import { newUser } from '../src/data/users.js';
import { expect, test } from '../src/fixtures.js';

// A generated user rendered through a mocked page: replace the mock with your real profile page.
test.describe('Profile', { tag: ['@feature:profile'] }, () => {
  test('shows the user name it receives', { tag: '@regression' }, async ({ page }) => {
    const user = newUser();
    const html = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    await page.route('**/qafundix-profile', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<h1>${html(user.name)}</h1><p>${html(user.email)}</p>`,
      }),
    );

    await page.goto('/qafundix-profile');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(user.name);
    await expect(page.getByText(user.email)).toBeVisible();
  });
});
