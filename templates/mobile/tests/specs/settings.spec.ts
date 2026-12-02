import { browser, expect } from '@wdio/globals';
import { createLogger } from 'qafundix';
import { restartApp } from 'qafundix/mobile';
import { SettingsScreen } from '../screens/settings.screen.js';

const logger = createLogger('settings-spec');
const appId = () => (browser.isIOS ? 'com.apple.Preferences' : 'com.android.settings');

// Tags go in the title; `npm run test:smoke` selects them with Mocha's --grep.
describe('Settings app @feature:settings', () => {
  it('opens on the device @smoke @regression', async () => {
    const settings = new SettingsScreen(browser);

    await settings.waitUntilOpen();

    expect(await settings.isInForeground(appId())).toBe(true);
    logger.info('Settings is open', { platform: browser.isIOS ? 'iOS' : 'Android' });
  });

  it('is open again after a restart @regression', async () => {
    const settings = new SettingsScreen(browser);

    await restartApp(browser, appId());

    await settings.waitUntilOpen();
    expect(await settings.isInForeground(appId())).toBe(true);
  });
});
