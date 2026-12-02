import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser } from 'webdriverio';
import { afterEach, describe, expect, it } from 'vitest';
import { isFrameworkError } from '../../src/index.js';
import {
  deviceCapabilities,
  openDeepLink,
  restartApp,
  swipe,
  switchToNative,
  switchToWebView,
} from '../../src/modules/mobile/index.js';

const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Records every driver call. `contexts` is what getContexts returns on each call. */
function fakeDriver({ isIOS = false, contexts = [['NATIVE_APP']] as unknown[][] } = {}) {
  const calls: unknown[][] = [];
  let contextCall = 0;
  const chain: Record<string, (...args: unknown[]) => unknown> = {};
  for (const step of ['move', 'down', 'pause', 'up']) {
    chain[step] = (...args: unknown[]) => {
      calls.push([`action.${step}`, ...args]);
      return chain;
    };
  }
  chain.perform = async () => void calls.push(['action.perform']);
  const driver = {
    isIOS,
    execute: async (...args: unknown[]) => void calls.push(['execute', ...args]),
    terminateApp: async (id: string) => void calls.push(['terminateApp', id]),
    activateApp: async (id: string) => void calls.push(['activateApp', id]),
    getContexts: async () => contexts[Math.min(contextCall++, contexts.length - 1)],
    switchContext: async (context: unknown) => void calls.push(['switchContext', context]),
    getWindowSize: async () => ({ width: 400, height: 800 }),
    action: (type: string, options: unknown) => {
      calls.push(['action', type, options]);
      return chain;
    },
  } as unknown as Browser;
  return { driver, calls };
}

describe('mobile actions', () => {
  it('opens deep links with the platform-specific app argument', async () => {
    const android = fakeDriver();
    await openDeepLink(android.driver, 'shop://orders/42', 'com.shop');
    expect(android.calls).toEqual([
      ['execute', 'mobile: deepLink', { url: 'shop://orders/42', package: 'com.shop' }],
    ]);

    const ios = fakeDriver({ isIOS: true });
    await openDeepLink(ios.driver, 'shop://orders/42', 'com.shop.ios');
    expect(ios.calls[0]?.[2]).toEqual({ url: 'shop://orders/42', bundleId: 'com.shop.ios' });
  });

  it('restarts an app by terminating and activating it', async () => {
    const { driver, calls } = fakeDriver();
    await restartApp(driver, 'com.shop');
    expect(calls).toEqual([
      ['terminateApp', 'com.shop'],
      ['activateApp', 'com.shop'],
    ]);
  });

  it('waits for a WebView and switches to the first one', async () => {
    const { driver, calls } = fakeDriver({
      contexts: [['NATIVE_APP'], ['NATIVE_APP', 'WEBVIEW_com.shop']],
    });
    await switchToWebView(driver, { timeoutMs: 5_000 });
    expect(calls).toEqual([['switchContext', 'WEBVIEW_com.shop']]);

    await switchToNative(driver);
    expect(calls.at(-1)).toEqual(['switchContext', 'NATIVE_APP']);
  });

  it('switches by URL or title through WebdriverIO, also with detailed contexts', async () => {
    const { driver, calls } = fakeDriver({
      contexts: [[{ id: 'NATIVE_APP' }, { id: 'WEBVIEW_1' }]],
    });
    await switchToWebView(driver, { url: /checkout/, title: 'Pay' });
    expect(calls).toEqual([['switchContext', { url: /checkout/, title: 'Pay' }]]);
  });

  it('reports a missing WebView clearly', async () => {
    const { driver } = fakeDriver({ contexts: [['NATIVE_APP'], [null]] });
    const error = await switchToWebView(driver, { timeoutMs: 600 }).catch((e: unknown) => e);
    expect(isFrameworkError(error, 'MOBILE_CONTEXT_NOT_FOUND')).toBe(true);
    expect((error as Error).message).toBe('No WebView appeared within 600 ms');
  });

  it.each([
    ['up', { x: 200, y: 640 }, { x: 200, y: 160 }],
    ['down', { x: 200, y: 160 }, { x: 200, y: 640 }],
    ['left', { x: 320, y: 400 }, { x: 80, y: 400 }],
    ['right', { x: 80, y: 400 }, { x: 320, y: 400 }],
  ] as const)('swipes %s across the middle of the screen', async (direction, from, to) => {
    const { driver, calls } = fakeDriver();
    await swipe(driver, direction);
    expect(calls).toEqual([
      ['action', 'pointer', { parameters: { pointerType: 'touch' } }],
      ['action.move', from],
      ['action.down'],
      ['action.pause', 100],
      ['action.move', { ...to, duration: 400 }],
      ['action.up'],
      ['action.perform'],
    ]);
  });

  it('rejects swipe distances off the screen', async () => {
    const { driver } = fakeDriver();
    await expect(swipe(driver, 'up', { distance: 1 })).rejects.toThrow(RangeError);
  });
});

describe('deviceCapabilities', () => {
  const base = {
    PLATFORM: 'Android',
    DEVICE_NAME: 'Default',
    APP_PACKAGE: 'com.shop',
    APP_ACTIVITY: '.Main',
  };
  const devicesFile = () => {
    const dir = mkdtempSync(join(tmpdir(), 'qafundix-devices-'));
    temp.push(dir);
    const file = join(dir, 'devices.json');
    writeFileSync(
      file,
      JSON.stringify({
        'pixel-8': { DEVICE_NAME: 'Pixel 8', UDID: 'emulator-5554' },
        'iphone-16': { PLATFORM: 'iOS', DEVICE_NAME: 'iPhone 16', BUNDLE_ID: 'com.shop.ios' },
      }),
    );
    return file;
  };

  it('returns the .env device when no device is selected', () => {
    const caps = deviceCapabilities({ variables: base });
    expect(caps).toHaveLength(1);
    expect(caps[0]?.['appium:deviceName']).toBe('Default');
  });

  it('builds one capability set per selected device', () => {
    const caps = deviceCapabilities({
      variables: { ...base, DEVICES: 'pixel-8, iphone-16' },
      devicesFile: devicesFile(),
    });
    expect(caps.map((c) => [c.platformName, c['appium:deviceName']])).toEqual([
      ['Android', 'Pixel 8'],
      ['iOS', 'iPhone 16'],
    ]);
    expect(caps[0]?.['appium:udid']).toBe('emulator-5554');
    expect(caps[1]?.['appium:bundleId']).toBe('com.shop.ios');
  });

  it('accepts DEVICE for a single device and explains unknown names and missing files', () => {
    const file = devicesFile();
    expect(
      deviceCapabilities({ variables: { ...base, DEVICE: 'pixel-8' }, devicesFile: file }),
    ).toHaveLength(1);

    const unknown = (() => {
      try {
        deviceCapabilities({ variables: { ...base, DEVICE: 'nokia' }, devicesFile: file });
      } catch (error) {
        return error as Error;
      }
    })();
    expect(isFrameworkError(unknown, 'MOBILE_CONFIG_INVALID')).toBe(true);
    expect(unknown?.message).toContain('Known devices: pixel-8, iphone-16');

    expect(() =>
      deviceCapabilities({
        variables: { ...base, DEVICE: 'x' },
        devicesFile: join(tmpdir(), 'none.json'),
      }),
    ).toThrow('Could not read the devices file');
  });

  it('turns on permission handling per platform', () => {
    const android = deviceCapabilities({ variables: { ...base, AUTO_GRANT_PERMISSIONS: 'true' } });
    expect(android[0]?.['appium:autoGrantPermissions']).toBe(true);
    const ios = deviceCapabilities({
      variables: {
        PLATFORM: 'iOS',
        DEVICE_NAME: 'iPhone',
        BUNDLE_ID: 'x',
        AUTO_GRANT_PERMISSIONS: 'yes',
      },
    });
    expect(ios[0]?.['appium:autoAcceptAlerts']).toBe(true);
    expect(ios[0]?.['appium:autoGrantPermissions']).toBeUndefined();
  });
});
