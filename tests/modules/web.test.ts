import type { Locator, Page } from '@playwright/test';
import { describe, expect, it } from 'vitest';
import { EnvironmentManager } from '../../src/index.js';
import { BasePage } from '../../src/modules/web/base-page.js';
import { BaseComponent } from '../../src/modules/web/base-component.js';
import { AUTH_STATE_FILE, defineWebConfig } from '../../src/modules/web/config.js';

describe('BasePage', () => {
  function fakePage() {
    const calls: string[] = [];
    const page = {
      goto: async (url: string) => void calls.push(`goto ${url}`),
      waitForLoadState: async (state: string) => void calls.push(`load ${state}`),
    } as unknown as Page;
    return { page, calls };
  }

  it('opens its path and waits until the page is ready', async () => {
    class Plain extends BasePage {
      readonly path = '/plain';
    }
    class Custom extends BasePage {
      readonly path = '/custom';
      override async waitUntilReady() {
        await this.page.waitForLoadState('networkidle');
      }
    }
    const { page, calls } = fakePage();

    const plain = new Plain(page);
    expect(await plain.open()).toBe(plain);
    await new Custom(page).open();

    expect(calls).toEqual([
      'goto /plain',
      'load domcontentloaded',
      'goto /custom',
      'load networkidle',
    ]);
  });
});

const env = (variables: Record<string, string>) => new EnvironmentManager(variables);

describe('defineWebConfig', () => {
  it('uses safe local defaults', () => {
    const config = defineWebConfig({}, { env: env({ BASE_URL: 'https://shop.example.test' }) });

    expect(config).toMatchObject({
      testDir: './tests',
      fullyParallel: true,
      forbidOnly: false,
      retries: 0,
      reporter: [
        ['list'],
        ['html', { open: 'never' }],
        ['junit', { outputFile: 'reports/junit.xml' }],
        ['qafundix/report/playwright', { module: 'web' }],
      ],
      use: {
        baseURL: 'https://shop.example.test/',
        headless: true,
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        trace: 'retain-on-failure',
      },
    });
    expect(config.workers).toBeUndefined();
    expect(config.projects?.map((project) => project.name)).toEqual(['chromium']);
  });

  it('reads CI, browser, headless, workers and retries from the environment', () => {
    const config = defineWebConfig(
      {},
      {
        env: env({
          BASE_URL: 'https://shop.example.test',
          CI: '1',
          BROWSER: 'firefox',
          HEADLESS: 'false',
          WORKERS: '2',
          RETRIES: '1',
        }),
      },
    );

    expect(config).toMatchObject({ forbidOnly: true, workers: 2, retries: 1 });
    expect(config.use?.headless).toBe(false);
    expect(config.projects?.[0]?.name).toBe('firefox');
    expect(config.projects?.[0]?.use?.defaultBrowserType).toBe('firefox');
    expect(
      defineWebConfig({}, { env: env({ BASE_URL: 'https://a.test', CI: 'true' }) }).retries,
    ).toBe(2);
  });

  it('lets overrides win and merges `use` key by key', () => {
    const config = defineWebConfig(
      { timeout: 60_000, projects: [{ name: 'mobile' }], use: { trace: 'on' } },
      { env: env({ BASE_URL: 'https://shop.example.test' }) },
    );

    expect(config.timeout).toBe(60_000);
    expect(config.projects).toEqual([{ name: 'mobile' }]);
    expect(config.use).toMatchObject({ trace: 'on', baseURL: 'https://shop.example.test/' });
  });

  it('requires BASE_URL unless a default is given, and rejects bad values', () => {
    expect(() => defineWebConfig({}, { env: env({}) })).toThrow('BASE_URL');
    expect(
      defineWebConfig({}, { env: env({}), defaultBaseUrl: 'https://default.test' }).use?.baseURL,
    ).toBe('https://default.test/');
    expect(() =>
      defineWebConfig({}, { env: env({ BASE_URL: 'https://a.test', BROWSER: 'edge' }) }),
    ).toThrow('BROWSER must be one of: chromium, firefox, webkit');
    expect(() => defineWebConfig({}, { env: env({ BASE_URL: 'shop.test' }) })).toThrow(
      'BASE_URL must be an absolute URL',
    );
  });

  it('creates one project per browser in BROWSERS', () => {
    const config = defineWebConfig(
      {},
      { env: env({ BASE_URL: 'https://a.test', BROWSERS: ' chromium, webkit ,chromium' }) },
    );
    expect(config.projects?.map((project) => project.name)).toEqual(['chromium', 'webkit']);

    for (const BROWSERS of ['chromium,edge', ' , ']) {
      expect(() =>
        defineWebConfig({}, { env: env({ BASE_URL: 'https://a.test', BROWSERS }) }),
      ).toThrow('BROWSERS must be a comma-separated list of: chromium, firefox, webkit');
    }
  });

  it('runs the login setup project first when USE_AUTH is true', () => {
    const config = defineWebConfig(
      {},
      { env: env({ BASE_URL: 'https://a.test', USE_AUTH: 'true', BROWSERS: 'chromium,firefox' }) },
    );

    expect(config.projects?.[0]).toEqual({ name: 'setup', testMatch: /.*\.setup\.ts/ });
    for (const project of config.projects?.slice(1) ?? []) {
      expect(project.dependencies).toEqual(['setup']);
      expect(project.use?.storageState).toBe(AUTH_STATE_FILE);
    }
    expect(AUTH_STATE_FILE).toBe('playwright/.auth/user.json');
  });

  it('adds the GitHub reporter and compact output on CI', () => {
    const config = defineWebConfig({}, { env: env({ BASE_URL: 'https://a.test', CI: 'true' }) });
    expect(config.reporter).toEqual([
      ['line'],
      ['html', { open: 'never' }],
      ['junit', { outputFile: 'reports/junit.xml' }],
      ['qafundix/report/playwright', { module: 'web' }],
      ['github'],
    ]);
  });
});

describe('BaseComponent', () => {
  it('scopes to its root and waits until visible', async () => {
    const calls: string[] = [];
    const root = {
      waitFor: async (options: { state: string }) => void calls.push(`wait ${options.state}`),
    } as unknown as Locator;
    class Card extends BaseComponent {}

    const card = new Card(root);
    expect(card.root).toBe(root);
    expect(await card.waitUntilVisible()).toBe(card);
    expect(calls).toEqual(['wait visible']);
  });
});
