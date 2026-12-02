import { expect, test } from '../src/fixtures.js';

// Playwright compares screenshots with saved baselines (tests/visual.spec.ts-snapshots/).
// - First run: the baseline is written and the test fails once; run it again. Commit baselines.
// - After an intended UI change: `npm run test:visual:update`, review the new images, commit.
// Baselines are per browser and operating system: create them where the tests run (e.g. CI).
test.describe('Visual', { tag: ['@feature:visual', '@visual'] }, () => {
  test('the main heading looks the same', { tag: '@regression' }, async ({ homePage }) => {
    await homePage.open();

    // Compare a stable part of the page. Mask or leave out content that changes on its own.
    await expect(homePage.heading).toHaveScreenshot('home-heading.png', {
      maxDiffPixelRatio: 0.01,
    });
  });
});
