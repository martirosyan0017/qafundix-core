/** The automation modules the CLI can create, in menu order. */
export const MODULE_IDS = ['web', 'mobile', 'api', 'database'] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const MOBILE_PLATFORMS = ['android', 'ios', 'both'] as const;
export type MobilePlatformChoice = (typeof MOBILE_PLATFORMS)[number];

export interface ModuleInfo {
  title: string;
  /** Shown next to the title in the menu. */
  hint: string;
  /** Commands to run after the project is created, after `cd`. */
  nextSteps: string[];
  /** What must exist outside npm before the tests can run. */
  needs?: string;
  /** How to run a single test file; used in the AI instructions. */
  runOneTest: string;
  /** Test runner name, for `.qafundix/project.json`. */
  runner: string;
}

export const MODULES: Readonly<Record<ModuleId, ModuleInfo>> = {
  web: {
    title: 'Web Automation',
    hint: 'Playwright, browsers, page objects',
    nextSteps: ['npm run test:smoke', 'npm run dashboard'],
    runOneTest: 'npx playwright test tests/home.spec.ts',
    runner: 'Playwright Test',
  },
  mobile: {
    title: 'Mobile Automation',
    hint: 'Appium + WebdriverIO, Android and iOS',
    nextSteps: ['npm run doctor', 'npm run test:smoke', 'npm run dashboard'],
    needs:
      'An Android emulator or device (Android SDK + Java), or on a Mac an iOS simulator with Xcode. ' +
      'Run "npm run doctor" to see what is missing.',
    runOneTest: 'npx wdio run wdio.conf.ts --spec tests/specs/settings.spec.ts',
    runner: 'WebdriverIO + Mocha + Appium',
  },
  api: {
    title: 'API Automation',
    hint: 'Playwright API testing, schemas, auth',
    nextSteps: ['npm run test:smoke', 'npm run dashboard'],
    runOneTest: 'npx playwright test tests/posts.spec.ts',
    runner: 'Playwright Test (request API)',
  },
  database: {
    title: 'Database Testing',
    hint: 'PostgreSQL, transactions, safe cleanup',
    nextSteps: ['npm run db:up', 'npm run doctor', 'npm test', 'npm run dashboard'],
    needs:
      'A PostgreSQL test database. "npm run db:up" starts one with Docker, ' +
      'or point DATABASE_URL at your own test database.',
    runOneTest: 'npx tsx --test tests/customers.test.ts',
    runner: 'Node.js test runner (node:test, via tsx)',
  },
};

/** Extra dev dependency for iOS projects. Only installed when iOS is chosen. */
export const IOS_DRIVER = { 'appium-xcuitest-driver': '^13.8.4' } as const;

/** Optional project capabilities. Each adds files from `templates/_addons/<id>/<module>/`. */
export const CAPABILITY_IDS = [
  'ai',
  'github-actions',
  'accessibility',
  'visual',
  'contract',
  'test-data',
] as const;
export type CapabilityId = (typeof CAPABILITY_IDS)[number];

export interface CapabilityInfo {
  title: string;
  hint: string;
  /** Modules the capability applies to. */
  modules: readonly ModuleId[];
  /** Selected unless the user says otherwise. */
  defaultOn: boolean;
  /** Added to the project's devDependencies. Nothing else is installed. */
  devDependencies?: Readonly<Record<string, string>>;
  /** Added to the project's npm scripts. */
  scripts?: Readonly<Record<string, string>>;
}

export const CAPABILITIES: Readonly<Record<CapabilityId, CapabilityInfo>> = {
  ai: {
    title: 'AI agent support',
    hint: 'AGENTS.md + .qafundix workflows for Claude Code, Codex, Cursor, Copilot; no packages',
    modules: MODULE_IDS,
    defaultOn: true,
  },
  'github-actions': {
    title: 'GitHub Actions',
    hint: 'pull request smoke run, nightly regression; no packages',
    modules: MODULE_IDS,
    defaultOn: true,
  },
  accessibility: {
    title: 'Accessibility checks',
    hint: 'axe-core scans of your pages; adds @axe-core/playwright',
    modules: ['web'],
    defaultOn: false,
    devDependencies: { '@axe-core/playwright': '^4.14.1' },
  },
  visual: {
    title: 'Visual regression',
    hint: "Playwright's built-in screenshot comparison; no packages",
    modules: ['web'],
    defaultOn: false,
    scripts: { 'test:visual:update': 'playwright test --grep @visual --update-snapshots' },
  },
  contract: {
    title: 'Contract checks',
    hint: 'JSON Schema / OpenAPI response validation; adds ajv',
    modules: ['api'],
    defaultOn: false,
    devDependencies: { ajv: '^8.20.0' },
  },
  'test-data': {
    title: 'Test data factories',
    hint: 'realistic random data; adds @faker-js/faker',
    modules: MODULE_IDS,
    defaultOn: false,
    devDependencies: { '@faker-js/faker': '^10.6.0' },
  },
};

export const isModuleId = (value: string): value is ModuleId =>
  (MODULE_IDS as readonly string[]).includes(value);

export const isMobilePlatform = (value: string): value is MobilePlatformChoice =>
  (MOBILE_PLATFORMS as readonly string[]).includes(value);

export const isCapabilityId = (value: string): value is CapabilityId =>
  (CAPABILITY_IDS as readonly string[]).includes(value);

/** Capabilities that apply to `module`, in menu order. */
export const capabilitiesFor = (module: ModuleId): CapabilityId[] =>
  CAPABILITY_IDS.filter((id) => CAPABILITIES[id].modules.includes(module));

/** The default selection for `module`. */
export const defaultCapabilities = (module: ModuleId): CapabilityId[] =>
  capabilitiesFor(module).filter((id) => CAPABILITIES[id].defaultOn);
