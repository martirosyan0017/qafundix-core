/**
 * Test data lives apart from tests, so the same checks can run with other values.
 * Every value here was read from the real site; replace them with your application's.
 */
export const homePage = { titlePattern: /Playwright/ } as const;

export const navigationLinks = [
  { name: 'Docs', url: /\/docs\/intro$/, heading: 'Installation' },
  { name: 'API', url: /\/docs\/api\/class-playwright$/, heading: 'Playwright Library' },
] as const;
