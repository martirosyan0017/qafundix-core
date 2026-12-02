import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../src/fixtures.js';

// Automated checks find many accessibility problems, but not all: keep testing with a keyboard
// and a screen reader too. Tags select the WCAG levels you need to meet.
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// Known violations that are accepted for now, so the test fails on NEW problems only.
// The example site (playwright.dev) had this one when this template was written (2026-11-29).
// For your own application, start with an empty list and add an entry only together with a
// ticket that fixes it; remove the entry when it is fixed.
const KNOWN_VIOLATIONS: string[] = ['label-content-name-mismatch'];

test.describe('Accessibility', { tag: ['@feature:accessibility', '@a11y'] }, () => {
  test(
    'the home page has no new WCAG A/AA violations',
    { tag: '@regression' },
    async ({ homePage, page }, testInfo) => {
      await homePage.open();

      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      // Every finding, known or new, is attached to the HTML report for review.
      await testInfo.attach('axe-violations', {
        body: JSON.stringify(results.violations, null, 2),
        contentType: 'application/json',
      });

      const found = results.violations.map((violation) => violation.id);
      expect(found.filter((id) => !KNOWN_VIOLATIONS.includes(id))).toEqual([]);
    },
  );
});
