import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  printReport,
  realSystem,
  runDoctor,
  type Check,
  type DoctorSystem,
} from '../../src/cli/commands/doctor.js';
import { run } from '../../src/cli/run.js';

const root = resolve(import.meta.dirname, '../..');
const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'qafundix-doctor-'));
  temp.push(dir);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
  return dir;
}

function system(cwd: string, overrides: Partial<DoctorSystem> = {}): DoctorSystem {
  return {
    cwd,
    env: {},
    platform: 'linux',
    nodeVersion: 'v24.22.1',
    homeDir: join(cwd, 'home'),
    which: () => undefined,
    run: () => undefined,
    canConnect: async () => true,
    httpStatus: async () => 200,
    ...overrides,
  };
}

const titles = (checks: Check[], status?: Check['status']) =>
  checks.filter((c) => !status || c.status === status).map((c) => c.title);

describe('doctor: project basics', () => {
  it('reports a missing package.json and an undetected module without failing', async () => {
    const checks = await runDoctor(undefined, system(project({})));
    expect(titles(checks, 'warn')).toEqual([
      'No package.json in this folder',
      'Module not detected',
    ]);
    expect(titles(checks, 'fail')).toEqual([]);
  });

  it('flags old Node.js, missing node_modules, a missing .env and an unknown module', async () => {
    const dir = project({
      'package.json': '{"dependencies":{"qafundix":"^1.0.0"},"devDependencies":{"pg":"8"}}',
      '.env.example': 'DATABASE_URL=postgres://u:p@localhost:5432/app_test\n',
    });
    const checks = await runDoctor(undefined, system(dir, { nodeVersion: 'v22.11.0' }));
    expect(titles(checks, 'fail')).toEqual(
      expect.arrayContaining([
        'Node.js v22.11.0 is too old',
        'Dependencies are not installed',
        'No .env file',
      ]),
    );
    expect((await runDoctor('desktop', system(dir)))[0]?.title).toBe('Unknown module "desktop"');
  });

  it('lists .env settings missing compared with .env.example (names only)', async () => {
    const dir = project({
      'package.json': '{}',
      '.qafundix/project.json': '{"module":"api"}',
      '.env.example': 'API_BASE_URL=https://x.test\nAPI_TOKEN=\n',
      '.env': 'API_BASE_URL=https://api.example.test\n',
    });
    const checks = await runDoctor(undefined, system(dir));
    const missing = checks.find((c) => c.title.startsWith('.env is missing'));
    expect(missing).toMatchObject({ status: 'warn', detail: 'API_TOKEN' });
    expect(titles(checks, 'ok')).toContain(
      'API_BASE_URL answers (https://api.example.test, HTTP 200)',
    );
  });
});

describe('doctor: module detection', () => {
  it('does not guess a module for folders that do not use qafundix, such as the framework itself', async () => {
    const framework = project({
      'package.json':
        '{"name":"qafundix","devDependencies":{"webdriverio":"10","@playwright/test":"1","pg":"8"}}',
      'node_modules/.keep': '',
    });
    const checks = await runDoctor(undefined, system(framework));
    expect(titles(checks, 'warn')).toContain('Module not detected');
    expect(titles(checks, 'fail')).toEqual([]);
    expect(titles(checks)).not.toContain('Module: mobile');
  });

  it('still uses .qafundix/project.json or --module without the dependency', async () => {
    const dir = project({
      'package.json': '{}',
      '.qafundix/project.json': '{"module":"database"}',
    });
    expect(titles(await runDoctor(undefined, system(dir)))).toContain('Module: database');
    expect(titles(await runDoctor('api', system(project({ 'package.json': '{}' }))))).toContain(
      'Module: api',
    );
  });
});

describe('doctor: web and api', () => {
  it('checks the browsers in BROWSERS and that BASE_URL answers', async () => {
    const dir = project({
      'package.json':
        '{"dependencies":{"qafundix":"^1.0.0"},"devDependencies":{"@playwright/test":"1"}}',
      'node_modules/.keep': '',
      '.env.example': 'BASE_URL=https://x.test\n',
      '.env': 'BASE_URL=https://shop.example.test\nBROWSERS=chromium,firefox\n',
    });
    mkdirSync(join(dir, 'browsers', 'chromium-1200'), { recursive: true });
    const checks = await runDoctor(
      undefined,
      system(dir, {
        env: { PLAYWRIGHT_BROWSERS_PATH: join(dir, 'browsers') },
        httpStatus: async () => undefined,
      }),
    );
    expect(titles(checks, 'ok')).toEqual(
      expect.arrayContaining([
        'Module: web',
        'Browser chromium installed',
        'Dependencies installed',
      ]),
    );
    const firefox = checks.find((c) => c.title === 'Browser firefox is not installed');
    expect(firefox?.fix).toBe('npx playwright install firefox --with-deps');
    expect(titles(checks, 'fail')).toContain(
      'BASE_URL cannot be reached: https://shop.example.test',
    );
  });

  it('uses the default Playwright folder per operating system and explains a bad URL', async () => {
    const dir = project({
      'package.json':
        '{"dependencies":{"qafundix":"^1.0.0"},"devDependencies":{"@playwright/test":"1"}}',
      '.env': 'BASE_URL=shop\n',
    });
    for (const platform of ['win32', 'darwin'] as const) {
      const checks = await runDoctor('web', system(dir, { platform }));
      expect(checks.find((c) => c.title.startsWith('Browser chromium'))?.detail).toContain(
        'ms-playwright',
      );
      expect(titles(checks, 'fail')).toContain(
        'Environment variable BASE_URL must be an absolute URL',
      );
    }
    const unset = await runDoctor('api', system(project({ 'package.json': '{}', '.env': '' })));
    expect(titles(unset, 'fail')).toContain('API_BASE_URL is not set');
  });
});

describe('doctor: database', () => {
  const pkg = '{"dependencies":{"qafundix":"^1.0.0","pg":"8"}}';

  it('passes for a reachable test database and never prints the password', async () => {
    const dir = project({
      'package.json': pkg,
      '.env': 'DATABASE_URL=postgres://qa:s3cret@db.local:6543/shop_test\n',
    });
    const checks = await runDoctor(undefined, system(dir));
    expect(titles(checks, 'ok')).toEqual(
      expect.arrayContaining([
        'Safety guard passed for database "shop_test"',
        'PostgreSQL answers at db.local:6543',
      ]),
    );
    expect(JSON.stringify(checks)).not.toContain('s3cret');
  });

  it('fails for a non-test database, production, no server or no URL', async () => {
    const live = project({
      'package.json': pkg,
      '.env': 'DATABASE_URL=postgres://u:p@localhost/shop\n',
      'compose.yaml': '',
    });
    const checks = await runDoctor(undefined, system(live, { canConnect: async () => false }));
    expect(titles(checks, 'fail')).toEqual(
      expect.arrayContaining([
        expect.stringContaining('does not look like a test database'),
        'Nothing answers at localhost:5432',
      ]),
    );
    expect(checks.find((c) => c.title === 'Nothing answers at localhost:5432')?.fix).toContain(
      'npm run db:up',
    );
    expect(titles(checks, 'warn')).toContain('Docker not found');

    const prod = project({
      'package.json': pkg,
      '.env': 'NODE_ENV=production\nDATABASE_URL=postgres://u:p@h/x_test\n',
    });
    expect(titles(await runDoctor(undefined, system(prod)), 'fail')).toContain(
      'Database tests refuse to run with NODE_ENV=production',
    );

    const invalid = project({ 'package.json': pkg, '.env': 'DATABASE_URL=nonsense\n' });
    expect(titles(await runDoctor(undefined, system(invalid)), 'fail')).toContain(
      'DATABASE_URL is not a valid URL (expected postgres://user:pass@host:5432/db)',
    );

    const none = project({ 'package.json': pkg, '.env': '' });
    expect(titles(await runDoctor(undefined, system(none)), 'fail')).toContain(
      'DATABASE_URL is not set',
    );
  });
});

describe('doctor: mobile', () => {
  const pkg = '{"dependencies":{"qafundix":"^1.0.0"},"devDependencies":{"webdriverio":"10"}}';
  const androidEnv =
    'PLATFORM=Android\nDEVICE_NAME=Pixel\nAPP_PACKAGE=com.android.settings\nAPP_ACTIVITY=.Settings\n';

  it('checks the Android SDK, adb devices, Java and the driver', async () => {
    const dir = project({
      'package.json': pkg,
      '.env': androidEnv,
      'node_modules/appium-uiautomator2-driver/package.json': '{}',
      'sdk/platform-tools/adb': '',
    });
    const checks = await runDoctor(
      undefined,
      system(dir, {
        nodeVersion: 'v24.22.1',
        env: { ANDROID_HOME: join(dir, 'sdk') },
        which: (command) => (command === 'java' ? '/usr/bin/java' : undefined),
        run: () => ({ status: 0, stdout: 'List of devices attached\nemulator-5554\tdevice\n' }),
      }),
    );
    expect(titles(checks, 'fail')).toEqual([]);
    expect(titles(checks, 'ok')).toEqual(
      expect.arrayContaining([
        'Mobile settings are valid',
        `Android SDK: ${join(dir, 'sdk')}`,
        '1 Android device(s) connected',
        'Java found',
        'Appium UiAutomator2 driver installed',
      ]),
    );
  });

  it('explains every missing Android tool and invalid settings', async () => {
    const dir = project({ 'package.json': pkg, '.env': 'PLATFORM=Android\n' });
    const checks = await runDoctor(undefined, system(dir, { nodeVersion: 'v24.11.0' }));
    expect(titles(checks, 'fail')).toEqual(
      expect.arrayContaining([
        'Node.js v24.11.0 is too old',
        'Mobile settings are invalid',
        'ANDROID_HOME is not set',
        'adb not found',
        'Java not found',
        'Appium UiAutomator2 driver missing',
      ]),
    );
    const settings = checks.find((c) => c.title === 'Mobile settings are invalid');
    expect(settings?.detail).toContain('DEVICE_NAME is required');
  });

  it('warns when no device is connected', async () => {
    const dir = project({ 'package.json': pkg, '.env': androidEnv });
    const checks = await runDoctor(
      undefined,
      system(dir, {
        env: { ANDROID_HOME: join(dir, 'missing-sdk') },
        which: (command) => (command === 'adb' ? '/sdk/adb' : undefined),
        run: () => ({ status: 0, stdout: 'List of devices attached\n\n' }),
      }),
    );
    expect(titles(checks, 'warn')).toContain('No Android device or emulator is running');
    expect(titles(checks, 'fail')).toContain(
      `ANDROID_HOME points to a missing folder: ${join(dir, 'missing-sdk')}`,
    );
  });

  it('needs macOS, Xcode and the XCUITest driver for iOS', async () => {
    const iosEnv = 'PLATFORM=iOS\nDEVICE_NAME=iPhone 16\nBUNDLE_ID=com.apple.Preferences\n';
    const dir = project({ 'package.json': pkg, '.env': iosEnv });
    expect(titles(await runDoctor(undefined, system(dir)), 'fail')).toEqual(
      expect.arrayContaining(['iOS testing needs macOS', 'Appium XCUITest driver missing']),
    );
    const mac = await runDoctor(
      undefined,
      system(dir, {
        platform: 'darwin',
        which: (c) => (c === 'xcrun' ? '/usr/bin/xcrun' : undefined),
      }),
    );
    expect(titles(mac, 'ok')).toContain('Xcode command line tools found');
  });
});

describe('doctor report and command', () => {
  it('prints fixes for problems and returns 1 when anything failed', () => {
    const lines: string[] = [];
    const code = printReport(
      [
        { status: 'ok', title: 'Node.js v24', fix: 'unused' },
        { status: 'warn', title: 'No device', detail: 'adb', fix: 'Start one' },
        { status: 'fail', title: 'No .env file', fix: 'Copy it' },
      ],
      (line) => lines.push(line),
    );
    expect(code).toBe(1);
    expect(lines).toEqual([
      'QAFundix doctor\n',
      '✔ Node.js v24',
      '! No device (adb)',
      '    Fix: Start one',
      '✖ No .env file',
      '    Fix: Copy it',
      '\n1 problem(s) to fix, 1 warning(s).',
    ]);
    expect(printReport([{ status: 'ok', title: 'fine' }], () => undefined)).toBe(0);
  });

  it('runs through the CLI and rejects extra arguments', async () => {
    const dir = project({});
    const out: string[] = [];
    const environment = {
      cwd: dir,
      isTTY: false,
      env: {},
      write: (text: string) => void out.push(text),
      writeError: (text: string) => void out.push(text),
      packageRoot: root,
      doctorSystem: system(dir),
    };
    expect(await run({ ...environment, argv: ['doctor'] }, root)).toBe(0);
    expect(out.join('\n')).toContain('Everything needed is in place, 2 warning(s).');
    expect(await run({ ...environment, argv: ['doctor', 'extra'] }, root)).toBe(1);
  });

  it('inspects the real machine without throwing', async () => {
    const real = realSystem(process.cwd(), process.env);
    expect(real.which('node')).toBeDefined();
    expect(real.which('definitely-not-a-command-qafundix')).toBeUndefined();
    expect(real.run(process.execPath, ['-e', 'process.stdout.write("hi")'])).toEqual({
      status: 0,
      stdout: 'hi',
    });
    expect(real.run('definitely-not-a-command-qafundix', [])).toBeUndefined();
    expect(await real.canConnect('127.0.0.1', 1, 1_000)).toBe(false);
    expect(await real.httpStatus('http://127.0.0.1:1/', 1_000)).toBeUndefined();
  });
});
