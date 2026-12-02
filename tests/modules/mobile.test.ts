import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Browser } from 'webdriverio';
import { afterEach, describe, expect, it } from 'vitest';
import { EnvironmentManager, isFrameworkError } from '../../src/index.js';
import {
  BaseScreen,
  mobileCapabilities,
  saveFailureArtifacts,
} from '../../src/modules/mobile/index.js';

const temp: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'qafundix-mobile-'));
  temp.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function problemsOf(variables: Record<string, string>): string[] {
  try {
    mobileCapabilities(new EnvironmentManager(variables));
  } catch (error) {
    expect(isFrameworkError(error, 'MOBILE_CONFIG_INVALID')).toBe(true);
    return (error as { metadata: { problems: string[] } }).metadata.problems;
  }
  throw new Error('expected invalid configuration');
}

describe('mobileCapabilities', () => {
  it('builds Android capabilities for an installed app', () => {
    const caps = mobileCapabilities(
      new EnvironmentManager({
        DEVICE_NAME: 'Pixel 8',
        APP_PACKAGE: 'com.android.settings',
        APP_ACTIVITY: '.Settings',
        PLATFORM_VERSION: '15',
        UDID: 'emulator-5554',
      }),
    );

    expect(caps).toEqual({
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:deviceName': 'Pixel 8',
      'appium:platformVersion': '15',
      'appium:udid': 'emulator-5554',
      'appium:appPackage': 'com.android.settings',
      'appium:appActivity': '.Settings',
      'appium:noReset': false,
      'appium:newCommandTimeout': 240,
    });
  });

  it('builds iOS capabilities with a bundle id', () => {
    const caps = mobileCapabilities(
      new EnvironmentManager({
        PLATFORM: 'iOS',
        DEVICE_NAME: 'iPhone 16',
        BUNDLE_ID: 'com.apple.Preferences',
        NO_RESET: 'yes',
        NEW_COMMAND_TIMEOUT: '60',
      }),
    );

    expect(caps).toMatchObject({
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:bundleId': 'com.apple.Preferences',
      'appium:noReset': true,
      'appium:newCommandTimeout': 60,
    });
    expect(caps['appium:appPackage']).toBeUndefined();
  });

  it('resolves APP_PATH and checks the file exists', () => {
    const dir = tempDir();
    const app = join(dir, 'app.apk');
    writeFileSync(app, '');

    const caps = mobileCapabilities(new EnvironmentManager({ DEVICE_NAME: 'x', APP_PATH: app }));
    expect(caps['appium:app']).toBe(resolve(app));

    expect(problemsOf({ DEVICE_NAME: 'x', APP_PATH: join(dir, 'missing.apk') })[0]).toContain(
      'APP_PATH does not point to an existing file',
    );
    expect(
      mobileCapabilities(new EnvironmentManager({ DEVICE_NAME: 'x', APP_PATH: 'missing.apk' }), {
        checkAppFile: false,
      })['appium:app'],
    ).toBe(resolve('missing.apk'));
  });

  it('reports every problem at once', () => {
    expect(
      problemsOf({ PLATFORM: 'Windows', NO_RESET: 'maybe', NEW_COMMAND_TIMEOUT: '0' }),
    ).toEqual([
      'Environment variable PLATFORM must be one of: Android, iOS',
      'DEVICE_NAME is required (emulator, simulator or device name)',
      'Environment variable NO_RESET must be true/false, 1/0, yes/no, or on/off',
      'Environment variable NEW_COMMAND_TIMEOUT must be an integer >= 1',
      'Set APP_PATH, or both APP_PACKAGE and APP_ACTIVITY, to choose the app',
    ]);
    expect(problemsOf({ PLATFORM: 'iOS', DEVICE_NAME: 'iPhone' })).toEqual([
      'Set APP_PATH or BUNDLE_ID to choose the app',
    ]);
    expect(problemsOf({ DEVICE_NAME: 'x', APP_PACKAGE: 'only.package' })).toHaveLength(1);
  });
});

describe('saveFailureArtifacts', () => {
  it('saves a screenshot and the page source under a safe file name', async () => {
    const dir = tempDir();
    const saved: string[] = [];
    const driver = {
      saveScreenshot: async (path: string) => {
        saved.push(path);
        writeFileSync(path, 'png');
      },
      getPageSource: async () => '<hierarchy/>',
    };

    const files = await saveFailureArtifacts(
      driver,
      'logs in: with "bad" password?*',
      join(dir, 'out'),
    );

    expect(saved).toEqual([files.screenshot]);
    expect(files.screenshot).toMatch(/logs-in-with-bad-password-\d+\.png$/);
    expect(readFileSync(files.pageSource, 'utf8')).toBe('<hierarchy/>');
    expect(existsSync(files.screenshot)).toBe(true);
  });

  it('falls back to "test" for names without safe characters', async () => {
    const dir = tempDir();
    const files = await saveFailureArtifacts(
      { saveScreenshot: async () => undefined, getPageSource: async () => '' },
      '***',
      dir,
    );
    expect(files.pageSource).toMatch(/[\\/]test-\d+\.xml$/);
  });
});

describe('BaseScreen', () => {
  class LoginScreen extends BaseScreen {
    readonly email = this.select({ android: '~email-android', ios: '~email-ios' });
    protected readonly readySelector = this.email;
    logIn(value: string) {
      return this.type(this.email, value);
    }
    pressSubmit() {
      return this.tap('~submit');
    }
    title() {
      return this.textOf('~title');
    }
  }

  function fakeDriver(isIOS: boolean) {
    const calls: string[] = [];
    const element = (selector: string) => ({
      waitForDisplayed: async ({ timeout }: { timeout: number }) =>
        void calls.push(`wait ${selector} ${timeout}`),
      isDisplayed: async () => true,
      click: async () => void calls.push(`click ${selector}`),
      setValue: async (value: string) => void calls.push(`set ${selector} ${value}`),
      getText: async () => 'Welcome',
    });
    return { driver: { isIOS, $: element } as unknown as Browser, calls };
  }

  it('picks the selector for the current platform and waits before acting', async () => {
    const android = fakeDriver(false);
    const screen = new LoginScreen(android.driver, 1_000);

    expect(screen.email).toBe('~email-android');
    expect(await screen.waitUntilOpen()).toBe(screen);
    expect(await screen.isOpen()).toBe(true);
    await screen.logIn('qa@example.test');
    await screen.pressSubmit();
    expect(await screen.title()).toBe('Welcome');
    expect(android.calls).toEqual([
      'wait ~email-android 1000',
      'wait ~email-android 1000',
      'set ~email-android qa@example.test',
      'wait ~submit 1000',
      'click ~submit',
      'wait ~title 1000',
    ]);

    expect(new LoginScreen(fakeDriver(true).driver).email).toBe('~email-ios');
  });
});
