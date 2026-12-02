import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BRAND_COLORS,
  compactLogoSvg,
  faviconSvg,
  logoSvg,
  symbolSvg,
  wordmarkSvg,
} from '../../src/report/brand.js';
import {
  ciInfo,
  environmentName,
  loadImage,
  resolveTheme,
  osLabel,
  readProjectSettings,
  resolveOptions,
  resolveQase,
  safeUrl,
} from '../../src/report/context.js';
import { escapeHtml, formatDateTime, renderDashboard } from '../../src/report/render.js';
import { displayPath, saveDashboard, type RunFacts } from '../../src/report/save.js';
import type { ReportTest } from '../../src/report/types.js';

const temp: string[] = [];
const project = (manifest: object = { name: 'shop-tests' }) => {
  const dir = mkdtempSync(join(tmpdir(), 'qafundix-report-'));
  temp.push(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest));
  return dir;
};
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

export const sample = (over: Partial<ReportTest> = {}): ReportTest => ({
  id: 't0',
  title: 'Add a book to the cart',
  feature: 'cart',
  file: 'tests/cart.spec.ts',
  suite: 'Cart',
  project: 'chromium',
  status: 'passed',
  durationMs: 1200,
  retries: 0,
  flaky: false,
  qaseIds: [],
  tags: [],
  attachments: [],
  ...over,
});

const facts = (over: Partial<RunFacts> = {}): RunFacts => ({
  startedAt: new Date(2026, 11, 1, 11, 50, 19),
  finishedAt: new Date(2026, 11, 1, 11, 51, 0),
  interrupted: false,
  module: 'web',
  executionType: 'Smoke',
  platform: 'Web · chromium',
  device: 'Desktop · 1 browser',
  ...over,
});

describe('brand', () => {
  it('draws every logo variant in the brand colours without effects', () => {
    for (const svg of [logoSvg(), symbolSvg(), wordmarkSvg(), compactLogoSvg(), faviconSvg()]) {
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
      expect(svg).toContain(BRAND_COLORS.orange);
      expect(svg).not.toMatch(/Gradient|filter|blur|shadow/i);
    }
    expect(logoSvg({ onDark: false })).toContain(BRAND_COLORS.black);
    expect(logoSvg()).toContain(BRAND_COLORS.white);
    expect(symbolSvg({ title: '' })).toContain('aria-hidden="true"');
    expect(wordmarkSvg({ title: 'Brand' })).toContain('<title>Brand</title>');
  });

  it('matches the generated asset files', () => {
    const asset = (file: string) =>
      readFileSync(join(import.meta.dirname, '../../assets/brand', file), 'utf8').trim();
    expect(asset('logo/qafundix-logo-on-dark.svg')).toBe(logoSvg({ onDark: true }));
    expect(asset('symbol/qafundix-symbol-on-light.svg')).toBe(symbolSvg({ onDark: false }));
    expect(asset('favicon/favicon.svg')).toBe(faviconSvg());
  });
});

describe('report context', () => {
  it('merges options over package.json over environment variables', () => {
    const dir = project({
      name: 'shop-tests',
      qafundix: { report: { company: 'Acme', title: 'From package' } },
    });
    const options = resolveOptions(
      { title: 'From option', cwd: dir },
      {
        QAFUNDIX_COMPANY: 'Env Co',
        QAFUNDIX_PROJECT: 'env-project',
        QAFUNDIX_REPORT_SCREENSHOTS: 'none',
      },
    );
    expect(options).toMatchObject({
      company: 'Acme',
      title: 'From option',
      project: 'env-project',
      screenshots: 'none',
      cwd: dir,
    });
    expect(resolveOptions({ cwd: dir }, {}).project).toBe('shop-tests');
    expect(readProjectSettings(join(dir, 'missing'))).toEqual({ report: {} });
    expect(readProjectSettings(project({ qafundix: { report: 'bad' } }))).toEqual({ report: {} });
  });

  it('embeds a custom logo only when it is safe to', () => {
    const dir = project();
    writeFileSync(join(dir, 'logo.svg'), '<svg/>');
    writeFileSync(join(dir, 'big.png'), Buffer.alloc(600 * 1024));
    expect(loadImage(dir, 'logo.svg').dataUri).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(loadImage(dir, 'logo.gif').warning).toBe(
      'Logo logo.gif must be one of SVG, PNG, JPG, JPEG, WEBP',
    );
    expect(loadImage(dir, 'icon.ico', 'Logo').warning).toMatch(/must be one of/);
    expect(loadImage(dir, 'icon.jpg', 'Favicon').warning).toBe(
      'Favicon icon.jpg must be one of SVG, PNG, ICO',
    );
    expect(loadImage(dir, 'nope.png').warning).toMatch(/not found/);
    expect(loadImage(dir, 'big.png').warning).toMatch(/512 KB/);
  });

  it('shows Qase status without inventing anything or showing the token', () => {
    expect(resolveQase({}, {})).toEqual({ state: 'not-configured', label: 'Not configured' });
    expect(resolveQase({}, { qase: { project: 'QFX' } })).toMatchObject({
      state: 'off',
      project: 'QFX',
    });
    expect(resolveQase({ QASE_MODE: 'off' }, {}).label).toBe('Off · nothing sent');
    expect(resolveQase({}, {}, ['playwright-qase-reporter']).state).toBe('off');
    expect(resolveQase({ QASE_MODE: 'report' }, {}).state).toBe('enabled');
    expect(resolveQase({ QASE_MODE: 'testops' }, {})).toEqual({
      state: 'incomplete',
      label: 'Missing QASE_TESTOPS_PROJECT, QASE_TESTOPS_API_TOKEN',
    });
    const enabled = resolveQase(
      {
        QASE_MODE: 'testops',
        QASE_TESTOPS_PROJECT: 'QFX',
        QASE_TESTOPS_API_TOKEN: 'secret-token',
        QASE_TESTOPS_RUN_ID: '42',
      },
      {},
    );
    expect(enabled).toEqual({
      state: 'enabled',
      label: 'TestOps · QFX · run 42',
      project: 'QFX',
      caseUrl: 'https://app.qase.io/case/QFX-{id}',
    });
    expect(JSON.stringify(enabled)).not.toContain('secret-token');
    expect(
      resolveQase({}, { qase: { project: 'A', url: 'https://qase.example/{id}' } }).caseUrl,
    ).toBe('https://qase.example/{id}');
  });

  it('names the environment, CI provider, OS and a safe URL', () => {
    expect(environmentName({ TEST_ENV: 'staging', NODE_ENV: 'test' }, {})).toBe('staging');
    expect(environmentName({}, { environment: 'qa' })).toBe('qa');
    expect(environmentName({}, {})).toBe('local');
    expect(
      ciInfo({
        GITHUB_ACTIONS: 'true',
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_RUN_ID: '9',
      }),
    ).toEqual({ ci: 'GitHub Actions', ciUrl: 'https://github.com/o/r/actions/runs/9' });
    expect(ciInfo({ GITHUB_ACTIONS: 'true' })).toEqual({ ci: 'GitHub Actions' });
    expect(ciInfo({ GITLAB_CI: 'true', CI_PIPELINE_URL: 'u' })).toEqual({
      ci: 'GitLab CI',
      ciUrl: 'u',
    });
    expect(ciInfo({ GITLAB_CI: 'true' })).toEqual({ ci: 'GitLab CI' });
    expect(ciInfo({ JENKINS_URL: 'j', BUILD_URL: 'b' })).toEqual({ ci: 'Jenkins', ciUrl: 'b' });
    expect(ciInfo({ JENKINS_URL: 'j' })).toEqual({ ci: 'Jenkins' });
    expect(ciInfo({ TF_BUILD: 'True' })).toEqual({ ci: 'Azure Pipelines' });
    expect(ciInfo({ CIRCLECI: 'true', CIRCLE_BUILD_URL: 'c' })).toEqual({
      ci: 'CircleCI',
      ciUrl: 'c',
    });
    expect(ciInfo({ CIRCLECI: 'true' })).toEqual({ ci: 'CircleCI' });
    expect(ciInfo({ BITBUCKET_BUILD_NUMBER: '1' })).toEqual({ ci: 'Bitbucket Pipelines' });
    expect(ciInfo({ CI: 'true' })).toEqual({ ci: 'CI' });
    expect(ciInfo({ CI: 'false' })).toEqual({});
    expect(osLabel('win32', '10.0')).toBe('Windows 10.0');
    expect(osLabel('darwin', '24')).toBe('macOS 24');
    expect(osLabel('aix', '7')).toBe('aix 7');
    expect(safeUrl('https://user:pw@shop.test/app/?token=1#x')).toBe('https://shop.test/app/');
    expect(safeUrl(new URL('https://shop.test/'))).toBe('https://shop.test');
    expect(safeUrl('not a url')).toBeUndefined();
    expect(safeUrl(42)).toBeUndefined();
  });
});

describe('saveDashboard', () => {
  it('writes the run, latest and history, all redacted', () => {
    const dir = project();
    const video = join(dir, 'video.webm');
    writeFileSync(video, 'video');
    const saved = saveDashboard(
      [
        sample({ title: 'Login password=hunter2' }),
        sample({
          id: 't1',
          status: 'failed',
          qaseIds: ['12'],
          error: {
            message: '\u001b[31mtoken=abc123\u001b[39m',
            stack: 'at x (Bearer abcdefghijkl)',
            location: 'tests/cart.spec.ts:4',
          },
          logs: `otp=123456\n${'x'.repeat(25_000)}`,
          reason: 'pin=1234',
          attachments: [
            { name: 'video', contentType: 'video/webm', path: 'attachments/1-video.webm' },
          ],
        }),
        sample({ id: 't2', status: 'skipped', error: { message: '   ' }, logs: '  ', reason: '' }),
      ],
      facts({ command: 'npx playwright test --password=secret' }),
      {
        env: { QASE_MODE: 'testops', QASE_TESTOPS_PROJECT: 'QFX', QASE_TESTOPS_API_TOKEN: 'tok' },
        options: { cwd: dir },
        files: [
          { from: video, to: 'attachments/1-video.webm' },
          { from: join(dir, 'missing.zip'), to: 'attachments/2-trace.zip' },
        ],
        runId: 'run-1',
        warn: () => undefined,
      },
    );

    expect(saved.runDir).toBe(join(dir, 'reports', 'qafundix', 'runs', '2026-12-01', 'run-1'));
    expect(existsSync(join(saved.runDir, 'attachments', '1-video.webm'))).toBe(true);
    const json = readFileSync(join(saved.runDir, 'results.json'), 'utf8');
    for (const secret of ['hunter2', 'abc123', 'abcdefghijkl', '123456', 'pin=1234', '=secret'])
      expect(json).not.toContain(secret);
    expect(saved.report.tests[1]?.logs).toMatch(/more characters cut$/);
    expect(saved.report.tests[2]).not.toHaveProperty('logs');
    expect(saved.report.tests[2]?.error?.message).toBe('Failed');
    expect(saved.report.run).toMatchObject({
      status: 'failed',
      executionType: 'Smoke',
      environment: 'local',
    });
    expect(saved.report.branding).toEqual({
      product: 'QAFundix Ecosystem',
      company: 'QAFundix',
      project: 'shop-tests',
      title: 'shop-tests test report',
    });

    const latest = readFileSync(saved.latestHtml, 'utf8');
    expect(latest).toContain('href="../runs/2026-12-01/run-1/attachments/1-video.webm"');
    expect(latest).toContain('href="https://app.qase.io/case/QFX-12"');
    expect(readFileSync(saved.html, 'utf8')).toContain('href="attachments/1-video.webm"');
    expect(
      JSON.parse(readFileSync(join(dir, 'reports/qafundix/history.json'), 'utf8')),
    ).toHaveLength(1);
  });

  it('keeps history newest first and prunes only old run folders', () => {
    const dir = project();
    const save = (day: number, keepRuns = 0) =>
      saveDashboard(
        [sample()],
        facts({ startedAt: new Date(2026, 11, day, 9), finishedAt: new Date(2026, 11, day, 10) }),
        {
          env: {},
          options: { cwd: dir, keepRuns, outputDir: 'out' },
          runId: `run-${day}`,
        },
      );
    save(1);
    save(3);
    save(2);
    const third = save(4, 2);
    expect(third.report.history.map((entry) => entry.runId)).toEqual(['run-4', 'run-3']);
    expect(existsSync(join(dir, 'out/runs/2026-12-01/run-1'))).toBe(false);
    expect(existsSync(join(dir, 'out/runs/2026-12-02/run-2'))).toBe(false);
    expect(existsSync(join(dir, 'out/runs/2026-12-03/run-3'))).toBe(true);
    writeFileSync(join(dir, 'out/history.json'), '{"not":"a list"}');
    expect(save(5).report.history).toHaveLength(1);
    writeFileSync(join(dir, 'out/history.json'), 'broken');
    expect(save(6).report.history).toHaveLength(1);
  });

  it('uses a custom logo and warns when it cannot', () => {
    const dir = project({ name: 'x', qafundix: { report: { logo: 'missing.svg' } } });
    const warnings: string[] = [];
    const saved = saveDashboard([], facts(), {
      env: {},
      options: { cwd: dir },
      warn: (m) => warnings.push(m),
    });
    expect(warnings[0]).toMatch(/missing.svg was not found; using the QAFundix logo/);
    writeFileSync(join(dir, 'logo.svg'), '<svg/>');
    const custom = saveDashboard([], facts(), { env: {}, options: { cwd: dir, logo: 'logo.svg' } });
    expect(custom.report.branding.logo).toMatch(/^data:image\/svg/);
    expect(readFileSync(custom.latestHtml, 'utf8')).toContain('class="custom-logo"');
    expect(saved.report.run.status).toBe('failed');
    expect(readFileSync(saved.latestHtml, 'utf8')).toContain('No tests were found for this run.');
  });

  it('shows paths relative to the project', () => {
    expect(displayPath(join('/a', 'b', 'c.html'), '/a')).toBe('b/c.html');
    expect(displayPath('/elsewhere/c.html', '/a/b')).toMatch(/elsewhere\/c.html$/);
  });
});

describe('renderDashboard', () => {
  const dir = () => project();
  const report = (tests: ReportTest[], options = {}) =>
    saveDashboard(tests, facts(), { env: {}, options: { cwd: dir(), ...options }, runId: 'r' })
      .report;

  it('escapes everything that comes from tests', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    const html = renderDashboard(report([sample({ title: '<img src=x onerror=alert(1)>' })]));
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('is a self-contained page with title, favicon and branding', () => {
    const html = renderDashboard(
      report(
        [
          sample({ status: 'passed', flaky: true, retries: 1, qaseIds: ['5'] }),
          sample({
            id: 't1',
            status: 'failed',
            retries: 2,
            file: 'tests/pay.spec.ts',
            feature: 'pay',
            error: { message: 'boom' },
            attachments: [
              { name: 'shot', contentType: 'image/png', dataUri: 'data:image/png;base64,AA==' },
            ],
          }),
          sample({ id: 't2', status: 'notRun', durationMs: 0, reason: 'Interrupted' }),
          sample({ id: 't3', status: 'blocked', feature: 'zeta', durationMs: 0 }),
        ],
        { company: 'Acme', project: 'acme-web' },
      ),
    );
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<title>✕ Smoke · 1/4 passed · acme-web — Acme</title>');
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,');
    expect(html).toContain('QAFundix Ecosystem');
    expect(html).toContain('<b>Company</b>Acme');
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+stylesheet|https?:\/\/fonts/);
    expect(html).toContain('Q-5');
    expect(html).toContain('2 retries');
    expect(html).toContain('flaky');
    expect(html.indexOf('data-feature="pay"')).toBeLessThan(html.indexOf('data-feature="cart"'));
    expect(html).toContain('Failed · interrupted'.replace(' · interrupted', ''));
  });

  it('hides the Qase column when Qase is not used', () => {
    expect(renderDashboard(report([sample()]))).toContain('<body class="no-qase">');
    expect(renderDashboard(report([sample({ qaseIds: ['1'] })]))).toContain('<body class="">');
  });

  it('marks interrupted runs and passed runs', () => {
    const r = report([sample()]);
    expect(renderDashboard(r)).toContain('class="result passed"');
    r.run = { ...r.run, status: 'failed', interrupted: true };
    expect(renderDashboard(r)).toContain('Failed · interrupted');
  });

  it('formats times with the UTC offset', () => {
    expect(formatDateTime('2026-12-01T07:50:19.000Z')).toMatch(
      /^2026-12-01 \d\d:50:19 \(UTC([+-]\d+(:\d\d)?)?\)$/,
    );
  });
});

describe('custom branding', () => {
  const save = (
    dir: string,
    env: NodeJS.ProcessEnv = {},
    warn: (message: string) => void = () => undefined,
  ) => saveDashboard([sample()], facts(), { env, options: { cwd: dir }, runId: 'b', warn });

  it('keeps the QAFundix design when nothing is configured', () => {
    const { report, latestHtml } = save(project());
    expect(report.branding).not.toHaveProperty('logo');
    expect(report.branding).not.toHaveProperty('favicon');
    expect(report.branding).not.toHaveProperty('theme');
    const html = readFileSync(latestHtml, 'utf8');
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,');
    expect(html).toContain('<p class="eyebrow">QAFundix Ecosystem</p>');
    expect(html).not.toContain('<style>:root{--');
  });

  it('picks up branding/logo.* and branding/favicon.* without any setting', () => {
    const dir = project();
    mkdirSync(join(dir, 'branding'));
    writeFileSync(join(dir, 'branding/logo.png'), 'png');
    writeFileSync(join(dir, 'branding/favicon.ico'), 'ico');
    const { report, latestHtml } = save(dir);
    expect(report.branding.logo).toMatch(/^data:image\/png;base64,/);
    expect(report.branding.favicon).toMatch(/^data:image\/x-icon;base64,/);
    expect(readFileSync(latestHtml, 'utf8')).toContain('<link rel="icon" type="image/x-icon"');
  });

  it('uses package.json settings: product, logo, favicon and colours', () => {
    const dir = project({
      name: 'pay-tests',
      qafundix: {
        report: {
          company: 'Acme',
          product: 'Acme Quality Hub',
          favicon: 'brand/icon.svg',
          theme: { accent: '#2563EB', header: '#f8fafc' },
        },
      },
    });
    mkdirSync(join(dir, 'brand'));
    writeFileSync(join(dir, 'brand/icon.svg'), '<svg/>');
    const { report, latestHtml } = save(dir);
    expect(report.branding).toMatchObject({
      company: 'Acme',
      product: 'Acme Quality Hub',
      theme: { accent: '#2563EB', header: '#f8fafc' },
    });
    const html = readFileSync(latestHtml, 'utf8');
    expect(html).toContain('<p class="eyebrow">Acme Quality Hub</p>');
    // A light header gets dark text and the black-and-orange logo.
    expect(html).toContain(
      '<style>:root{--orange:#2563EB;--ink:#f8fafc;--head-text:#16171a;--head-soft:#3b3d45;--head-muted:#5d6069}</style>',
    );
    expect(html).toContain(`fill="${BRAND_COLORS.black}"`);
    expect(html).toContain('Generated by QAFundix Ecosystem');
  });

  it('reads branding from environment variables for CI', () => {
    const dir = project();
    writeFileSync(join(dir, 'logo.svg'), '<svg/>');
    const { report, latestHtml } = save(dir, {
      QAFUNDIX_PRODUCT: 'CI Hub',
      QAFUNDIX_REPORT_LOGO: 'logo.svg',
      QAFUNDIX_REPORT_ACCENT: '#16a34a',
      QAFUNDIX_REPORT_HEADER: '#000',
    });
    expect(report.branding).toMatchObject({
      product: 'CI Hub',
      theme: { accent: '#16a34a', header: '#000' },
    });
    expect(readFileSync(latestHtml, 'utf8')).toContain(
      '<style>:root{--orange:#16a34a;--ink:#000}</style>',
    );
    expect(save(project(), { QAFUNDIX_REPORT_ACCENT: '#123456' }).report.branding.theme).toEqual({
      accent: '#123456',
    });
  });

  it('ignores colours that are not hex values and missing files, with a warning', () => {
    const warnings: string[] = [];
    const theme = resolveTheme(
      { accent: 'red;}</style><script>alert(1)</script>', header: '' } as never,
      (message) => warnings.push(message),
    );
    expect(theme).toBeUndefined();
    expect(warnings[0]).toMatch(/Theme accent .* is not a hex colour/);
    expect(resolveTheme(undefined, () => undefined)).toBeUndefined();
    expect(resolveTheme('blue' as never, () => undefined)).toBeUndefined();
    expect(resolveTheme({ header: ' #ABC ' }, () => undefined)).toEqual({ header: '#ABC' });

    const dir = project({ name: 'x', qafundix: { report: { favicon: 'nope.svg' } } });
    const messages: string[] = [];
    const { report } = save(dir, {}, (message) => void messages.push(message));
    expect(report.branding).not.toHaveProperty('favicon');
    expect(messages).toEqual(['Favicon nope.svg was not found; using the QAFundix favicon.']);
  });
});
