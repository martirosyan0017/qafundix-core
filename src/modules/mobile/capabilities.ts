import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ERROR_CODES, EnvironmentManager, FrameworkError } from '../../core/index.js';

export type MobilePlatform = 'Android' | 'iOS';

/** W3C capabilities for one Appium session. */
export interface MobileCapabilities {
  platformName: MobilePlatform;
  'appium:automationName': 'UiAutomator2' | 'XCUITest';
  'appium:deviceName': string;
  'appium:platformVersion'?: string;
  'appium:udid'?: string;
  'appium:app'?: string;
  'appium:appPackage'?: string;
  'appium:appActivity'?: string;
  'appium:bundleId'?: string;
  'appium:autoGrantPermissions'?: boolean;
  'appium:autoAcceptAlerts'?: boolean;
  'appium:noReset': boolean;
  'appium:newCommandTimeout': number;
}

export interface MobileCapabilitiesOptions {
  /** Check that `APP_PATH` points to an existing file. Defaults to true. */
  checkAppFile?: boolean;
}

/**
 * Builds Appium capabilities from environment variables and reports every problem at once:
 *
 * - `PLATFORM`: Android (default) or iOS
 * - `DEVICE_NAME`: emulator, simulator or device name (required)
 * - `PLATFORM_VERSION`, `UDID`: optional, to pick a specific device
 * - The app, one of:
 *   - `APP_PATH`: .apk / .app / .ipa to install
 *   - Android: `APP_PACKAGE` and `APP_ACTIVITY` of an installed app
 *   - iOS: `BUNDLE_ID` of an installed app
 * - `NO_RESET`: keep app data between sessions (default false)
 * - `NEW_COMMAND_TIMEOUT`: seconds Appium waits for the next command (default 240)
 * - `AUTO_GRANT_PERMISSIONS`: grant Android permissions / accept iOS alerts (default false)
 */
export function mobileCapabilities(
  env: EnvironmentManager = new EnvironmentManager(),
  options: MobileCapabilitiesOptions = {},
): MobileCapabilities {
  const problems: string[] = [];
  const attempt = <T>(read: () => T): T | undefined => {
    try {
      return read();
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
      return undefined;
    }
  };
  const text = (key: string) => env.get(key)?.trim() || undefined;

  const platform = attempt(() => env.oneOf('PLATFORM', ['Android', 'iOS'], 'Android')) ?? 'Android';
  const deviceName = text('DEVICE_NAME');
  if (!deviceName) problems.push('DEVICE_NAME is required (emulator, simulator or device name)');
  const noReset = attempt(() => env.getBoolean('NO_RESET', false)) ?? false;
  const newCommandTimeout =
    attempt(() => env.getNumber('NEW_COMMAND_TIMEOUT', 240, { integer: true, min: 1 })) ?? 240;

  const capabilities: MobileCapabilities = {
    platformName: platform,
    'appium:automationName': platform === 'Android' ? 'UiAutomator2' : 'XCUITest',
    'appium:deviceName': deviceName ?? '',
    'appium:noReset': noReset,
    'appium:newCommandTimeout': newCommandTimeout,
  };
  const platformVersion = text('PLATFORM_VERSION');
  if (platformVersion) capabilities['appium:platformVersion'] = platformVersion;
  const udid = text('UDID');
  if (udid) capabilities['appium:udid'] = udid;
  if (attempt(() => env.getBoolean('AUTO_GRANT_PERMISSIONS', false))) {
    // Android grants runtime permissions at install; iOS accepts permission alerts.
    if (platform === 'Android') capabilities['appium:autoGrantPermissions'] = true;
    else capabilities['appium:autoAcceptAlerts'] = true;
  }

  const appPath = text('APP_PATH');
  if (appPath) {
    const file = resolve(appPath);
    if (options.checkAppFile !== false && !existsSync(file))
      problems.push(`APP_PATH does not point to an existing file: ${file}`);
    capabilities['appium:app'] = file;
  } else if (platform === 'Android') {
    const appPackage = text('APP_PACKAGE');
    const appActivity = text('APP_ACTIVITY');
    if (appPackage && appActivity) {
      capabilities['appium:appPackage'] = appPackage;
      capabilities['appium:appActivity'] = appActivity;
    } else {
      problems.push('Set APP_PATH, or both APP_PACKAGE and APP_ACTIVITY, to choose the app');
    }
  } else {
    const bundleId = text('BUNDLE_ID');
    if (bundleId) capabilities['appium:bundleId'] = bundleId;
    else problems.push('Set APP_PATH or BUNDLE_ID to choose the app');
  }

  if (problems.length) {
    throw new FrameworkError(`Mobile configuration is invalid:\n- ${problems.join('\n- ')}`, {
      code: ERROR_CODES.MOBILE_CONFIG_INVALID,
      metadata: { problems },
    });
  }
  return capabilities;
}

export interface DeviceCapabilitiesOptions extends MobileCapabilitiesOptions {
  /** JSON file with named devices. Defaults to `config/devices.json`. */
  devicesFile?: string;
  /** Base variables. Defaults to `process.env` (plus `.env`). */
  variables?: NodeJS.ProcessEnv;
}

/**
 * Capabilities for one or more named devices, for running on several devices at once.
 * `config/devices.json` maps a device name to the variables that differ for it:
 *
 * ```json
 * { "pixel-8": { "DEVICE_NAME": "Pixel 8", "UDID": "emulator-5554" },
 *   "iphone-16": { "PLATFORM": "iOS", "DEVICE_NAME": "iPhone 16" } }
 * ```
 *
 * `DEVICES=pixel-8,iphone-16` (or `DEVICE=pixel-8`) picks devices; the rest comes from `.env`.
 * Without either, this is `[mobileCapabilities()]`.
 */
export function deviceCapabilities(options: DeviceCapabilitiesOptions = {}): MobileCapabilities[] {
  const base = new EnvironmentManager(options.variables ?? process.env);
  const selected = (base.get('DEVICES') ?? base.get('DEVICE') ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (selected.length === 0) return [mobileCapabilities(base, options)];

  const file = resolve(options.devicesFile ?? 'config/devices.json');
  let devices: Record<string, Record<string, string>>;
  try {
    devices = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  } catch (error) {
    throw new FrameworkError(`Could not read the devices file ${file}`, {
      code: ERROR_CODES.MOBILE_CONFIG_INVALID,
      metadata: { file },
      cause: error,
    });
  }
  const variables = options.variables ?? process.env;
  return selected.map((name) => {
    const overlay = devices[name];
    if (!overlay || typeof overlay !== 'object') {
      throw new FrameworkError(
        `Device "${name}" is not in ${file}. Known devices: ${Object.keys(devices).join(', ') || 'none'}`,
        { code: ERROR_CODES.MOBILE_CONFIG_INVALID, metadata: { device: name, file } },
      );
    }
    return mobileCapabilities(new EnvironmentManager({ ...variables, ...overlay }), options);
  });
}
