import { createLogger, EnvironmentManager } from 'qafundix';
import { deviceCapabilities, saveFailureArtifacts } from 'qafundix/mobile';
import { writeJUnitDashboard } from 'qafundix/report';

const env = new EnvironmentManager();
const logger = createLogger('mobile-tests', env);
// Reads PLATFORM, DEVICE_NAME, the app settings and more from .env, and stops with a clear list
// of problems if something is missing (`npm run check:config` shows the result).
// DEVICES=pixel-8,iphone-16 runs on several devices from config/devices.json at once.
const capabilities = deviceCapabilities();
const startedAt = new Date();

export const config: WebdriverIO.Config = {
  runner: 'local',
  specs: ['./tests/specs/**/*.spec.ts'],
  // One session per device, all devices in parallel.
  maxInstances: capabilities.length,
  capabilities,

  logLevel: 'warn',
  outputDir: 'reports/logs',
  waitforTimeout: 15_000,
  connectionRetryTimeout: 120_000,
  connectionRetryCount: 2,

  // Starts the Appium server from node_modules for the run and stops it afterwards.
  services: [['appium', { logPath: 'reports/logs' }]],

  framework: 'mocha',
  mochaOpts: { ui: 'bdd', timeout: 120_000 },
  reporters: ['spec', ['junit', { outputDir: 'reports/junit' }]],

  onPrepare() {
    logger.info('Starting mobile run', {
      devices: capabilities.map((c) => `${c.platformName} ${c['appium:deviceName']}`),
    });
  },

  async afterTest(test, _context, { passed }) {
    if (passed) return;
    const files = await saveFailureArtifacts(browser, test.title);
    logger.warn('Test failed; screenshot and screen source saved', { ...files });
  },

  // The QAFundix dashboard from this run's JUnit files and failure screenshots:
  // reports/qafundix/latest/index.html (`npm run dashboard` opens it).
  onComplete() {
    try {
      const report = writeJUnitDashboard({
        junit: 'reports/junit',
        failuresDir: 'reports/failures',
        module: 'mobile',
        since: startedAt,
        startedAt,
        platform: [...new Set(capabilities.map((c) => String(c.platformName)))].join(', '),
        device: capabilities.map((c) => String(c['appium:deviceName'])).join(', '),
      });
      if (report) logger.info(`QAFundix dashboard: ${report.latestHtml}`);
    } catch (error) {
      // A report problem must never change the test result.
      logger.warn('QAFundix dashboard could not be written', { error: String(error) });
    }
  },
};
