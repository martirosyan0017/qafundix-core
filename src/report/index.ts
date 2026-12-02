/**
 * qafundix/report: the QAFundix test execution dashboard.
 *
 * - Playwright (Web, API): `qafundix/report/playwright` (added by defineWebConfig/defineApiConfig)
 * - Node.js test runner (Database): `--test-reporter=qafundix/report/node-test`
 * - WebdriverIO/Appium (Mobile) and any JUnit tool: `writeJUnitDashboard()` or `qafundix report --junit`
 */
export {
  BRAND_COLORS,
  compactLogoSvg,
  faviconSvg,
  logoSvg,
  symbolSvg,
  wordmarkSvg,
  type LogoOptions,
} from './brand.js';
export {
  BRANDING_DIR,
  DEFAULT_OUTPUT_DIR,
  PRODUCT_NAME,
  type DashboardOptions,
} from './context.js';
export { computeStats, executionType, qaseIdsFrom, runStatus } from './model.js';
export { createRedactor, REDACTED, type RedactOptions, type Redactor } from './redact.js';
export { renderDashboard, type RenderOptions } from './render.js';
export {
  saveDashboard,
  type FileCopy,
  type RunFacts,
  type SaveContext,
  type SavedDashboard,
} from './save.js';
export { testsFromJUnit, writeJUnitDashboard, type JUnitDashboardOptions } from './junit.js';
export type {
  HistoryEntry,
  QaseInfo,
  ReportAttachment,
  ReportBranding,
  ReportError,
  ReportModule,
  ReportRun,
  ReportStats,
  ReportTheme,
  ReportTest,
  RunStatus,
  TestReport,
  TestStatus,
} from './types.js';
