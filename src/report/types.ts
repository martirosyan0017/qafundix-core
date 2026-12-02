/** Result of one test in the dashboard. */
export const TEST_STATUSES = ['passed', 'failed', 'blocked', 'skipped', 'notRun'] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

/** PASSED only when nothing failed and everything that should run did run. */
export type RunStatus = 'passed' | 'failed';

export type ReportModule = 'web' | 'api' | 'mobile' | 'database' | 'other';

export interface ReportAttachment {
  name: string;
  contentType: string;
  /** Embedded image (`data:` URI), so the downloaded report keeps it. */
  dataUri?: string;
  /** File copied next to the report, relative to the run folder (videos, traces). */
  path?: string;
}

export interface ReportError {
  message: string;
  stack?: string;
  /** `file:line` where the test failed, relative to the project. */
  location?: string;
}

export interface ReportTest {
  /** Stable id inside one report. */
  id: string;
  /** Title without tags and Qase markers. */
  title: string;
  /** Feature the test belongs to (`@feature:` tag, folder or file). */
  feature: string;
  /** Spec file, relative to the project. */
  file: string;
  /** describe() blocks around the test, joined with " › ". */
  suite: string;
  /** Playwright project, browser or device. */
  project?: string;
  status: TestStatus;
  durationMs: number;
  retries: number;
  /** Passed only after a retry. */
  flaky: boolean;
  qaseIds: string[];
  tags: string[];
  /** Why the test was skipped, blocked or not run. */
  reason?: string;
  error?: ReportError;
  logs?: string;
  attachments: ReportAttachment[];
}

export interface ReportStats {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  notRun: number;
  flaky: number;
  /** passed ÷ (passed + failed + not run), in percent with one decimal; 0 without such tests. */
  passRate: number;
}

/** Report colours; any colour left out keeps the QAFundix design. */
export interface ReportTheme {
  /** Accent: header line, small headings, links, Qase IDs. QAFundix: #F88818 (orange). */
  accent?: string;
  /** Header background. QAFundix: #0B0B0C (black). Text turns dark on a light header. */
  header?: string;
}

export interface ReportBranding {
  /** Product line above the title. Default "QAFundix Ecosystem". */
  product: string;
  company?: string;
  project: string;
  title: string;
  /** Custom logo as a `data:` URI; the QAFundix logo is used when missing. */
  logo?: string;
  /** Custom favicon as a `data:` URI; the QAFundix favicon is used when missing. */
  favicon?: string;
  /** Custom colours (checked hex values). */
  theme?: ReportTheme;
}

export interface ReportRun {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  status: RunStatus;
  /** True when the run was stopped (Ctrl+C, timeout, max failures, crash). */
  interrupted: boolean;
  /** Single, Feature, Smoke, Sanity, Regression, Full, Rerun or a custom name. */
  executionType: string;
  module: ReportModule;
  environment: string;
  platform: string;
  device: string;
  os: string;
  /** CI provider, or undefined for a local run. */
  ci?: string;
  /** Link to the CI run, when the provider gives one. */
  ciUrl?: string;
  baseUrl?: string;
  command?: string;
}

export type QaseState = 'not-configured' | 'off' | 'enabled' | 'incomplete';

export interface QaseInfo {
  state: QaseState;
  label: string;
  project?: string;
  /** Case link with `{id}` in place of the case number. */
  caseUrl?: string;
}

export interface HistoryEntry {
  runId: string;
  startedAt: string;
  status: RunStatus;
  interrupted: boolean;
  executionType: string;
  durationMs: number;
  stats: ReportStats;
  /** Run folder relative to the report folder, with forward slashes. */
  path: string;
}

/** Everything the dashboard shows; also saved as `results.json` next to every report. */
export interface TestReport {
  schemaVersion: 1;
  generator: string;
  branding: ReportBranding;
  run: ReportRun;
  qase: QaseInfo;
  stats: ReportStats;
  tests: ReportTest[];
  /** Most recent runs first, this one included. */
  history: HistoryEntry[];
}
