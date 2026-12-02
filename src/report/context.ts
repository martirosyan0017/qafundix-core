import { existsSync, readFileSync, statSync } from 'node:fs';
import { release } from 'node:os';
import { extname, resolve } from 'node:path';
import type { RedactOptions } from './redact.js';
import type { QaseInfo, ReportBranding, ReportModule, ReportTheme } from './types.js';

export const PRODUCT_NAME = 'QAFundix Ecosystem';
export const DEFAULT_COMPANY = 'QAFundix';
export const DEFAULT_OUTPUT_DIR = 'reports/qafundix';

/** Options for every dashboard adapter (Playwright, Node.js test runner, JUnit, CLI). */
export interface DashboardOptions {
  /** Report folder. Default `reports/qafundix` (`QAFUNDIX_REPORT_DIR`). */
  outputDir?: string;
  /** Company shown in the header. Default "QAFundix". */
  company?: string;
  /** Project name. Default: `name` in package.json. */
  project?: string;
  /** Report title. Default "<project> test report". */
  title?: string;
  /** Product line above the title. Default "QAFundix Ecosystem". */
  product?: string;
  /**
   * Your logo (SVG, PNG, JPEG or WebP, up to 512 KB). Default: `branding/logo.*` when that file
   * exists, else the QAFundix logo.
   */
  logo?: string;
  /**
   * Your browser-tab icon (SVG, PNG or ICO, up to 512 KB). Default: `branding/favicon.*` when
   * that file exists, else the QAFundix favicon.
   */
  favicon?: string;
  /** Your colours as hex values, e.g. `{ "accent": "#2563EB", "header": "#0F172A" }`. */
  theme?: ReportTheme;
  module?: ReportModule;
  /** Environment name. Default: QAFUNDIX_ENV, TEST_ENV, ENVIRONMENT or NODE_ENV, else "local". */
  environment?: string;
  /** Platform label, e.g. "Web · Chromium" or "Android". */
  platform?: string;
  /** Device, browser or runtime label. */
  device?: string;
  /** Smoke, Sanity, Regression…; detected from the command line when missing. */
  executionType?: string;
  qase?: { project?: string; url?: string };
  redact?: RedactOptions;
  /** Failure screenshots: embedded in the report (default) or left out. */
  screenshots?: 'embed' | 'none';
  /** Keep only the newest N runs in history; 0 (default) keeps all. */
  keepRuns?: number;
  /** Project folder. Default: the current folder. */
  cwd?: string;
}

interface ProjectSettings {
  name?: string;
  report: Omit<DashboardOptions, 'cwd' | 'redact'>;
}

/** Reads `name` and the optional `"qafundix": { "report": { … } }` block of package.json. */
export function readProjectSettings(cwd: string): ProjectSettings {
  try {
    const manifest = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8')) as {
      name?: unknown;
      qafundix?: { report?: unknown };
    };
    const report = manifest.qafundix?.report;
    return {
      ...(typeof manifest.name === 'string' ? { name: manifest.name } : {}),
      report: report && typeof report === 'object' ? (report as ProjectSettings['report']) : {},
    };
  } catch {
    return { report: {} };
  }
}

/** Reporter options win over package.json, which wins over environment variables. */
export function resolveOptions(
  options: DashboardOptions,
  env: NodeJS.ProcessEnv,
): DashboardOptions & { cwd: string } {
  const cwd = options.cwd ?? process.cwd();
  const settings = readProjectSettings(cwd);
  const fromEnv: DashboardOptions = {};
  const set = <K extends keyof DashboardOptions>(key: K, variable: string) => {
    const value = env[variable]?.trim();
    if (value) fromEnv[key] = value as DashboardOptions[K];
  };
  set('outputDir', 'QAFUNDIX_REPORT_DIR');
  set('company', 'QAFUNDIX_COMPANY');
  set('project', 'QAFUNDIX_PROJECT');
  set('title', 'QAFUNDIX_REPORT_TITLE');
  set('product', 'QAFUNDIX_PRODUCT');
  set('logo', 'QAFUNDIX_REPORT_LOGO');
  set('favicon', 'QAFUNDIX_REPORT_FAVICON');
  const accent = env.QAFUNDIX_REPORT_ACCENT?.trim();
  const header = env.QAFUNDIX_REPORT_HEADER?.trim();
  if (accent || header)
    fromEnv.theme = { ...(accent ? { accent } : {}), ...(header ? { header } : {}) };
  set('executionType', 'QAFUNDIX_RUN_TYPE');
  set('platform', 'QAFUNDIX_PLATFORM');
  set('device', 'QAFUNDIX_DEVICE');
  if (env.QAFUNDIX_REPORT_SCREENSHOTS?.trim() === 'none') fromEnv.screenshots = 'none';
  const merged = { ...fromEnv, ...settings.report, ...options, cwd };
  if (!merged.project && settings.name) merged.project = settings.name;
  return merged;
}

const IMAGE_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};
const LOGO_EXTENSIONS = ['.svg', '.png', '.jpg', '.jpeg', '.webp'];
const FAVICON_EXTENSIONS = ['.svg', '.png', '.ico'];
/** Folder checked for `logo.*` and `favicon.*` when no path is configured. */
export const BRANDING_DIR = 'branding';

/** Embeds an image file; returns the reason when it cannot be used. */
export function loadImage(
  cwd: string,
  path: string,
  kind: 'Logo' | 'Favicon' = 'Logo',
): { dataUri?: string; warning?: string } {
  const file = resolve(cwd, path);
  const extension = extname(file).toLowerCase();
  const allowed = kind === 'Logo' ? LOGO_EXTENSIONS : FAVICON_EXTENSIONS;
  const type = allowed.includes(extension) ? IMAGE_TYPES[extension] : undefined;
  if (!type) {
    const names = allowed.map((ext) => ext.slice(1).toUpperCase()).join(', ');
    return { warning: `${kind} ${path} must be one of ${names}` };
  }
  if (!existsSync(file)) return { warning: `${kind} ${path} was not found` };
  if (statSync(file).size > 512 * 1024) return { warning: `${kind} ${path} is larger than 512 KB` };
  return { dataUri: `data:${type};base64,${readFileSync(file).toString('base64')}` };
}

/** `branding/<name>.<ext>` when the project has one. */
function conventionFile(
  cwd: string,
  name: string,
  extensions: readonly string[],
): string | undefined {
  for (const extension of extensions) {
    const path = `${BRANDING_DIR}/${name}${extension}`;
    if (existsSync(resolve(cwd, path))) return path;
  }
  return undefined;
}

const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Keeps only valid hex colours, so a setting can never break or inject into the page. */
export function resolveTheme(
  theme: ReportTheme | undefined,
  warn: (message: string) => void,
): ReportTheme | undefined {
  if (!theme || typeof theme !== 'object') return undefined;
  const result: ReportTheme = {};
  for (const key of ['accent', 'header'] as const) {
    const value = theme[key];
    if (value === undefined || value === '') continue;
    if (typeof value === 'string' && HEX_COLOUR.test(value.trim())) result[key] = value.trim();
    else
      warn(
        `Theme ${key} "${String(value)}" is not a hex colour like #F88818; using the QAFundix colour.`,
      );
  }
  return Object.keys(result).length ? result : undefined;
}

export function resolveBranding(
  options: DashboardOptions & { cwd: string },
  warn: (message: string) => void,
): ReportBranding {
  const project = options.project?.trim() || 'QAFundix project';
  const branding: ReportBranding = {
    product: options.product?.trim() || PRODUCT_NAME,
    company: options.company?.trim() || DEFAULT_COMPANY,
    project,
    title: options.title?.trim() || `${project} test report`,
  };
  const logo = options.logo ?? conventionFile(options.cwd, 'logo', LOGO_EXTENSIONS);
  if (logo) {
    const { dataUri, warning } = loadImage(options.cwd, logo, 'Logo');
    if (dataUri) branding.logo = dataUri;
    if (warning) warn(`${warning}; using the QAFundix logo.`);
  }
  const favicon = options.favicon ?? conventionFile(options.cwd, 'favicon', FAVICON_EXTENSIONS);
  if (favicon) {
    const { dataUri, warning } = loadImage(options.cwd, favicon, 'Favicon');
    if (dataUri) branding.favicon = dataUri;
    if (warning) warn(`${warning}; using the QAFundix favicon.`);
  }
  const theme = resolveTheme(options.theme, warn);
  if (theme) branding.theme = theme;
  return branding;
}

/**
 * Qase status from the standard Qase reporter settings. Only reads them: the dashboard never
 * creates Qase runs or sends results. The API token is checked for presence, never shown.
 */
export function resolveQase(
  env: NodeJS.ProcessEnv,
  options: DashboardOptions,
  reporterNames: readonly string[] = [],
): QaseInfo {
  const mode = env.QASE_MODE?.trim().toLowerCase();
  const project = (options.qase?.project ?? env.QASE_TESTOPS_PROJECT)?.trim() || undefined;
  const reporter = reporterNames.some((name) => /qase/i.test(name));
  const caseUrl =
    options.qase?.url?.trim() ||
    (project ? `https://app.qase.io/case/${encodeURIComponent(project)}-{id}` : undefined);
  const base = { ...(project ? { project } : {}), ...(caseUrl ? { caseUrl } : {}) };

  if (!mode && !reporter) {
    return project
      ? { state: 'off', label: 'IDs only · no Qase reporter', ...base }
      : { state: 'not-configured', label: 'Not configured' };
  }
  if (mode === 'off' || (!mode && reporter)) {
    return { state: 'off', label: 'Off · nothing sent', ...base };
  }
  if (mode === 'report') return { state: 'enabled', label: 'Local Qase report', ...base };
  const missing = [
    ...(project ? [] : ['QASE_TESTOPS_PROJECT']),
    ...(env.QASE_TESTOPS_API_TOKEN?.trim() ? [] : ['QASE_TESTOPS_API_TOKEN']),
  ];
  if (missing.length)
    return { state: 'incomplete', label: `Missing ${missing.join(', ')}`, ...base };
  const run = env.QASE_TESTOPS_RUN_ID?.trim();
  return {
    state: 'enabled',
    label: `TestOps · ${project}${run ? ` · run ${run}` : ''}`,
    ...base,
  };
}

export function environmentName(env: NodeJS.ProcessEnv, options: DashboardOptions): string {
  return (
    options.environment?.trim() ||
    [env.QAFUNDIX_ENV, env.TEST_ENV, env.ENVIRONMENT, env.NODE_ENV]
      .map((value) => value?.trim())
      .find(Boolean) ||
    'local'
  );
}

/** CI provider name and a link to the run, or nothing for a local run. */
export function ciInfo(env: NodeJS.ProcessEnv): { ci?: string; ciUrl?: string } {
  if (env.GITHUB_ACTIONS === 'true') {
    const url =
      env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
        ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
        : undefined;
    return { ci: 'GitHub Actions', ...(url ? { ciUrl: url } : {}) };
  }
  if (env.GITLAB_CI)
    return { ci: 'GitLab CI', ...(env.CI_PIPELINE_URL ? { ciUrl: env.CI_PIPELINE_URL } : {}) };
  if (env.JENKINS_URL) return { ci: 'Jenkins', ...(env.BUILD_URL ? { ciUrl: env.BUILD_URL } : {}) };
  if (env.TF_BUILD) return { ci: 'Azure Pipelines' };
  if (env.CIRCLECI)
    return { ci: 'CircleCI', ...(env.CIRCLE_BUILD_URL ? { ciUrl: env.CIRCLE_BUILD_URL } : {}) };
  if (env.BITBUCKET_BUILD_NUMBER) return { ci: 'Bitbucket Pipelines' };
  if (env.CI && env.CI !== 'false') return { ci: 'CI' };
  return {};
}

export function osLabel(platform: NodeJS.Platform = process.platform, version = release()): string {
  const names: Partial<Record<NodeJS.Platform, string>> = {
    win32: 'Windows',
    darwin: 'macOS',
    linux: 'Linux',
  };
  return `${names[platform] ?? platform} ${version}`;
}

/** Origin and path only: no user name, password, query or fragment. */
export function safeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' && !(value instanceof URL)) return undefined;
  try {
    const url = new URL(String(value));
    return `${url.origin}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return undefined;
  }
}
