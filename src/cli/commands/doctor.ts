import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { parse } from 'dotenv';
import { EnvironmentManager } from '../../core/index.js';
import { describeConnection, assertSafeTestDatabase } from '../../modules/database/safety.js';
import { deviceCapabilities } from '../../modules/mobile/capabilities.js';
import { isModuleId, type ModuleId } from '../modules.js';

export type CheckStatus = 'ok' | 'warn' | 'fail';

export interface Check {
  status: CheckStatus;
  title: string;
  detail?: string;
  /** What to do about a warning or failure. */
  fix?: string;
}

/** Everything the doctor reads from the machine, so tests can replace it. */
export interface DoctorSystem {
  cwd: string;
  env: NodeJS.ProcessEnv;
  platform: NodeJS.Platform;
  nodeVersion: string;
  homeDir: string;
  /** Full path of a command on PATH, or undefined. */
  which(command: string): string | undefined;
  /** Runs a command without a shell; undefined when it cannot start. */
  run(command: string, args: string[]): { status: number | null; stdout: string } | undefined;
  /** True when a TCP connection to host:port succeeds within the timeout. */
  canConnect(host: string, port: number, timeoutMs: number): Promise<boolean>;
  /** HTTP status of a GET, or undefined when the server cannot be reached. */
  httpStatus(url: string, timeoutMs: number): Promise<number | undefined>;
}

const MOBILE_NODE = '22.23.4, 24.22.1 or 26.12.1';

/** `qafundix doctor`: checks the machine and the project in the current folder. */
export async function runDoctor(
  moduleFlag: string | undefined,
  system: DoctorSystem,
): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (check: Check) => checks.push(check);
  const pkg = readJson<{
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  }>(join(system.cwd, 'package.json'));
  const module = detectModule(moduleFlag, system.cwd, pkg);
  if (moduleFlag !== undefined && !isModuleId(moduleFlag)) {
    add({
      status: 'fail',
      title: `Unknown module "${moduleFlag}"`,
      fix: 'Use web, mobile, api or database.',
    });
    return checks;
  }

  // Node.js
  const node = parseVersion(system.nodeVersion);
  const nodeOk = module === 'mobile' ? mobileNodeSupported(node) : atLeast(node, [22, 12, 0]);
  add(
    nodeOk
      ? { status: 'ok', title: `Node.js ${system.nodeVersion}` }
      : {
          status: 'fail',
          title: `Node.js ${system.nodeVersion} is too old`,
          fix: `Install Node.js ${module === 'mobile' ? MOBILE_NODE : '22.12'} or newer from https://nodejs.org`,
        },
  );

  // Project
  if (!pkg) {
    add({
      status: 'warn',
      title: 'No package.json in this folder',
      detail: 'Only machine checks were run.',
      fix: 'Run "npx qafundix doctor" inside a project folder, or create one with "npx qafundix create".',
    });
  } else {
    add(
      existsSync(join(system.cwd, 'node_modules'))
        ? { status: 'ok', title: 'Dependencies installed' }
        : { status: 'fail', title: 'Dependencies are not installed', fix: 'Run "npm install".' },
    );
  }
  if (!module) {
    add({
      status: 'warn',
      title: 'Module not detected',
      fix: 'Pass it explicitly: "npx qafundix doctor --module web" (or mobile, api, database).',
    });
    return checks;
  }
  add({ status: 'ok', title: `Module: ${module}` });

  const env = readProjectEnv(system, checks);

  if (module === 'web') await checkWeb(system, env, add);
  if (module === 'api') await checkUrl(system, env, 'API_BASE_URL', add);
  if (module === 'mobile') checkMobile(system, env, add);
  if (module === 'database') await checkDatabase(system, env, add);
  return checks;
}

/** Variables from .env layered under the real environment (which wins, as in EnvironmentManager). */
function readProjectEnv(system: DoctorSystem, checks: Check[]): NodeJS.ProcessEnv {
  const envFile = join(system.cwd, '.env');
  const exampleFile = join(system.cwd, '.env.example');
  const fromFile = existsSync(envFile) ? parse(readFileSync(envFile)) : {};
  if (!existsSync(envFile)) {
    checks.push({
      status: existsSync(exampleFile) ? 'fail' : 'warn',
      title: 'No .env file',
      fix: existsSync(exampleFile)
        ? 'Copy .env.example to .env and fill in your values.'
        : 'Create .env with your settings.',
    });
  } else if (existsSync(exampleFile)) {
    const expected = Object.keys(parse(readFileSync(exampleFile)));
    const missing = expected.filter((key) => !(key in fromFile) && system.env[key] === undefined);
    checks.push(
      missing.length
        ? {
            status: 'warn',
            title: `.env is missing ${missing.length} setting(s) from .env.example`,
            detail: missing.join(', '),
            fix: 'Copy those lines from .env.example to .env.',
          }
        : { status: 'ok', title: '.env has every setting from .env.example' },
    );
  }
  return { ...fromFile, ...system.env };
}

async function checkWeb(system: DoctorSystem, env: NodeJS.ProcessEnv, add: (check: Check) => void) {
  const cache =
    env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== '0'
      ? env.PLAYWRIGHT_BROWSERS_PATH
      : system.platform === 'win32'
        ? join(env.LOCALAPPDATA ?? join(system.homeDir, 'AppData', 'Local'), 'ms-playwright')
        : system.platform === 'darwin'
          ? join(system.homeDir, 'Library', 'Caches', 'ms-playwright')
          : join(system.homeDir, '.cache', 'ms-playwright');
  const installed = existsSync(cache) ? readdirSync(cache) : [];
  const browsers = (env.BROWSERS ?? env.BROWSER ?? 'chromium')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  for (const browser of browsers) {
    const found = installed.some((folder) => folder.startsWith(`${browser}-`));
    add(
      found
        ? { status: 'ok', title: `Browser ${browser} installed` }
        : {
            status: 'fail',
            title: `Browser ${browser} is not installed`,
            detail: `Looked in ${cache}`,
            fix: `npx playwright install ${browser}${system.platform === 'linux' ? ' --with-deps' : ''}`,
          },
    );
  }
  await checkUrl(system, env, 'BASE_URL', add);
}

async function checkUrl(
  system: DoctorSystem,
  env: NodeJS.ProcessEnv,
  variable: string,
  add: (check: Check) => void,
) {
  let url: URL | undefined;
  try {
    url = new EnvironmentManager(env).getUrl(variable);
  } catch (error) {
    add({
      status: 'fail',
      title: (error as Error).message,
      fix: `Set ${variable} to a full https:// URL in .env.`,
    });
    return;
  }
  if (!url) {
    add({ status: 'fail', title: `${variable} is not set`, fix: `Set ${variable} in .env.` });
    return;
  }
  const status = await system.httpStatus(url.toString(), 5_000);
  add(
    status === undefined
      ? {
          status: 'fail',
          title: `${variable} cannot be reached: ${url.origin}`,
          fix: 'Check the URL, your network, VPN or proxy.',
        }
      : { status: 'ok', title: `${variable} answers (${url.origin}, HTTP ${status})` },
  );
}

function checkMobile(system: DoctorSystem, env: NodeJS.ProcessEnv, add: (check: Check) => void) {
  let platforms = new Set<string>([env.PLATFORM?.trim() || 'Android']);
  try {
    const capabilities = deviceCapabilities({
      variables: env,
      devicesFile: join(system.cwd, 'config', 'devices.json'),
    });
    platforms = new Set(capabilities.map((c) => c.platformName));
    add({
      status: 'ok',
      title: 'Mobile settings are valid',
      detail: capabilities.map((c) => `${c.platformName} ${c['appium:deviceName']}`).join(', '),
    });
  } catch (error) {
    add({
      status: 'fail',
      title: 'Mobile settings are invalid',
      detail: (error as Error).message.replace(/\n/g, ' '),
      fix: 'Fix the listed settings in .env (npm run check:config shows the same list).',
    });
  }

  const driverInstalled = (name: string) => existsSync(join(system.cwd, 'node_modules', name));
  if (platforms.has('Android')) {
    const sdk = env.ANDROID_HOME ?? env.ANDROID_SDK_ROOT;
    add(
      sdk && existsSync(sdk)
        ? { status: 'ok', title: `Android SDK: ${sdk}` }
        : {
            status: 'fail',
            title: sdk
              ? `ANDROID_HOME points to a missing folder: ${sdk}`
              : 'ANDROID_HOME is not set',
            fix: 'Install Android Studio, then set ANDROID_HOME to its SDK folder and open a new terminal.',
          },
    );
    const adb =
      system.which('adb') ?? (sdk ? findIn(join(sdk, 'platform-tools'), 'adb', system) : undefined);
    if (!adb) {
      add({
        status: 'fail',
        title: 'adb not found',
        fix: 'Add <Android SDK>/platform-tools to PATH.',
      });
    } else {
      const result = system.run(adb, ['devices']);
      const devices = (result?.stdout ?? '')
        .split(/\r?\n/)
        .slice(1)
        .filter((line) => /\tdevice$/.test(line.trim()) || /\sdevice$/.test(line.trim()));
      add(
        devices.length
          ? { status: 'ok', title: `${devices.length} Android device(s) connected` }
          : {
              status: 'warn',
              title: 'No Android device or emulator is running',
              fix: 'Start an emulator (Android Studio > Device Manager), then check with "adb devices".',
            },
      );
    }
    const java =
      system.which('java') ??
      (env.JAVA_HOME ? findIn(join(env.JAVA_HOME, 'bin'), 'java', system) : undefined);
    add(
      java
        ? { status: 'ok', title: 'Java found' }
        : {
            status: 'fail',
            title: 'Java not found',
            fix: 'Install a JDK (Android Studio includes one) and set JAVA_HOME.',
          },
    );
    add(
      driverInstalled('appium-uiautomator2-driver')
        ? { status: 'ok', title: 'Appium UiAutomator2 driver installed' }
        : {
            status: 'fail',
            title: 'Appium UiAutomator2 driver missing',
            fix: 'npm install -D appium-uiautomator2-driver',
          },
    );
  }
  if (platforms.has('iOS')) {
    if (system.platform !== 'darwin') {
      add({
        status: 'fail',
        title: 'iOS testing needs macOS',
        fix: 'Run iOS tests on a Mac with Xcode.',
      });
    } else {
      add(
        system.which('xcrun')
          ? { status: 'ok', title: 'Xcode command line tools found' }
          : {
              status: 'fail',
              title: 'Xcode not found',
              fix: 'Install Xcode, open it once, then run "xcode-select --install".',
            },
      );
    }
    add(
      driverInstalled('appium-xcuitest-driver')
        ? { status: 'ok', title: 'Appium XCUITest driver installed' }
        : {
            status: 'fail',
            title: 'Appium XCUITest driver missing',
            fix: 'npm install -D appium-xcuitest-driver',
          },
    );
  }
}

async function checkDatabase(
  system: DoctorSystem,
  env: NodeJS.ProcessEnv,
  add: (check: Check) => void,
) {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    add({
      status: 'fail',
      title: 'DATABASE_URL is not set',
      fix: 'Set DATABASE_URL in .env (see .env.example).',
    });
    return;
  }
  let target;
  try {
    target = assertSafeTestDatabase(url, { env: new EnvironmentManager(env) });
    add({ status: 'ok', title: `Safety guard passed for database "${target.database}"` });
  } catch (error) {
    add({
      status: 'fail',
      title: (error as Error).message,
      fix: 'Point DATABASE_URL at a test database (a name such as *_test). Never use production.',
    });
    try {
      target = describeConnection(url);
    } catch {
      return;
    }
  }
  const reachable = await system.canConnect(target.host, target.port, 3_000);
  const hasCompose = existsSync(join(system.cwd, 'compose.yaml'));
  add(
    reachable
      ? { status: 'ok', title: `PostgreSQL answers at ${target.host}:${target.port}` }
      : {
          status: 'fail',
          title: `Nothing answers at ${target.host}:${target.port}`,
          fix: hasCompose
            ? 'Start the local database with "npm run db:up".'
            : 'Start your PostgreSQL server.',
        },
  );
  if (hasCompose && !system.which('docker'))
    add({
      status: 'warn',
      title: 'Docker not found',
      detail: 'Needed only for "npm run db:up".',
      fix: 'Install Docker Desktop, or use your own PostgreSQL test database.',
    });
}

function detectModule(
  flag: string | undefined,
  cwd: string,
  pkg:
    { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | undefined,
): ModuleId | undefined {
  if (flag !== undefined) return isModuleId(flag) ? flag : undefined;
  const project = readJson<{ module?: string }>(join(cwd, '.qafundix', 'project.json'));
  if (project?.module && isModuleId(project.module)) return project.module;
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  // Guess from dependencies only in projects that use QAFundix. Other folders, including the
  // QAFundix repository itself (which has every framework as a dev tool), are not guessed.
  if (!deps.qafundix) return undefined;
  if (deps.webdriverio || deps['@wdio/cli']) return 'mobile';
  if (deps.pg) return 'database';
  if (deps['@playwright/test']) {
    const example = existsSync(join(cwd, '.env.example'))
      ? readFileSync(join(cwd, '.env.example'), 'utf8')
      : '';
    return /^API_BASE_URL=/m.test(example) ? 'api' : 'web';
  }
  return undefined;
}

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

function findIn(folder: string, command: string, system: DoctorSystem): string | undefined {
  const names = system.platform === 'win32' ? [`${command}.exe`, `${command}.cmd`] : [command];
  return names.map((name) => join(folder, name)).find((path) => existsSync(path));
}

type Version = [number, number, number];
const parseVersion = (version: string): Version => {
  const [major = 0, minor = 0, patch = 0] = version.replace(/^v/, '').split('.').map(Number);
  return [major, minor, patch];
};
const atLeast = (v: Version, min: Version): boolean =>
  v[0] !== min[0] ? v[0] > min[0] : v[1] !== min[1] ? v[1] > min[1] : v[2] >= min[2];
const mobileNodeSupported = (v: Version): boolean =>
  (v[0] === 22 && atLeast(v, [22, 23, 4])) ||
  (v[0] === 24 && atLeast(v, [24, 22, 1])) ||
  (v[0] >= 26 && atLeast(v, [26, 12, 1]));

/** The real machine. */
export function realSystem(cwd: string, env: NodeJS.ProcessEnv): DoctorSystem {
  const system: DoctorSystem = {
    cwd,
    env,
    platform: process.platform,
    nodeVersion: process.version,
    homeDir: homedir(),
    which(command) {
      for (const folder of (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean)) {
        const found = findIn(folder, command, system);
        if (found) return found;
      }
      return undefined;
    },
    run(command, args) {
      const result = spawnSync(command, args, { encoding: 'utf8', timeout: 15_000 });
      return result.error ? undefined : { status: result.status, stdout: result.stdout };
    },
    canConnect: (host, port, timeoutMs) =>
      new Promise((resolve) => {
        const socket = connect({ host, port });
        const done = (ok: boolean) => {
          socket.destroy();
          resolve(ok);
        };
        socket.setTimeout(timeoutMs, () => done(false));
        socket.once('connect', () => done(true));
        socket.once('error', () => done(false));
      }),
    async httpStatus(url, timeoutMs) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(timeoutMs),
          redirect: 'manual',
        });
        return response.status;
      } catch {
        return undefined;
      }
    },
  };
  return system;
}

const SYMBOL: Record<CheckStatus, string> = { ok: '✔', warn: '!', fail: '✖' };

/** Plain-text report; returns the exit code (1 when anything failed). */
export function printReport(checks: Check[], write: (line: string) => void): number {
  write('QAFundix doctor\n');
  for (const check of checks) {
    write(`${SYMBOL[check.status]} ${check.title}${check.detail ? ` (${check.detail})` : ''}`);
    if (check.fix && check.status !== 'ok') write(`    Fix: ${check.fix}`);
  }
  const failed = checks.filter((c) => c.status === 'fail').length;
  const warned = checks.filter((c) => c.status === 'warn').length;
  write(
    `\n${failed ? `${failed} problem(s) to fix` : 'Everything needed is in place'}` +
      `${warned ? `, ${warned} warning(s)` : ''}.`,
  );
  return failed ? 1 : 0;
}
