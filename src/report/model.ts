import type { ReportStats, ReportTest, RunStatus, TestStatus } from './types.js';

export function computeStats(tests: readonly Pick<ReportTest, 'status' | 'flaky'>[]): ReportStats {
  const count = (status: TestStatus) => tests.filter((test) => test.status === status).length;
  const passed = count('passed');
  const failed = count('failed');
  const notRun = count('notRun');
  const shouldRun = passed + failed + notRun;
  return {
    total: tests.length,
    passed,
    failed,
    blocked: count('blocked'),
    skipped: count('skipped'),
    notRun,
    flaky: tests.filter((test) => test.flaky).length,
    passRate: shouldRun ? Math.round((passed / shouldRun) * 1000) / 10 : 0,
  };
}

/** PASSED needs at least one passed test, no failures, nothing left unrun and no interruption. */
export function runStatus(stats: ReportStats, interrupted: boolean): RunStatus {
  return stats.passed > 0 && stats.failed === 0 && stats.notRun === 0 && !interrupted
    ? 'passed'
    : 'failed';
}

const QASE_TAG = /^@?qase[:=-]?(\d+(?:[,+]\d+)*)$/i;
const QASE_TITLE = /\s*\(Qase IDs?:\s*([\d,\s]+)\)/i;
const FEATURE_TAG = /^@?feature[:=-](.+)$/i;

/** Qase case ids from `@qase:12` tags, `qase`/`QaseID` annotations and `(Qase ID: 12)` titles. */
export function qaseIdsFrom(input: {
  title: string;
  tags?: readonly string[];
  annotations?: readonly { type: string; description?: string | undefined }[];
}): string[] {
  const ids: string[] = [];
  const add = (value: string) => {
    for (const id of value.split(/[,+\s]+/))
      if (/^\d+$/.test(id) && !ids.includes(id)) ids.push(id);
  };
  for (const tag of input.tags ?? []) {
    const match = QASE_TAG.exec(tag);
    if (match?.[1]) add(match[1]);
  }
  for (const annotation of input.annotations ?? []) {
    if (/^qase[\s_-]?(ids?)?$/i.test(annotation.type) && annotation.description)
      add(annotation.description);
  }
  const fromTitle = QASE_TITLE.exec(input.title);
  if (fromTitle?.[1]) add(fromTitle[1]);
  return ids;
}

/** Tags written in a title (`@smoke`, `@feature:cart`, `@qase:12`). */
export function tagsInTitle(title: string): string[] {
  return [...title.matchAll(/(?:^|\s)(@[\w:.=+-]+)/g)].map((match) => match[1] as string);
}

/** The title people read: tags and `(Qase ID: …)` removed. */
export function cleanTitle(title: string): string {
  const cleaned = title
    .replace(QASE_TITLE, '')
    .replace(/(?:^|\s)@[\w:.=+-]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || title.trim();
}

export function featureFromTags(tags: readonly string[]): string | undefined {
  for (const tag of tags) {
    const match = FEATURE_TAG.exec(tag);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

/** Feature for a spec file: its folder below the test folder, or the file name without suffixes. */
export function featureFromFile(file: string): string {
  const parts = file.replace(/\\/g, '/').split('/').filter(Boolean);
  const folders = parts
    .slice(0, -1)
    .filter((part) => !/^(tests?|specs?|e2e|__tests__)$/i.test(part));
  if (folders.length) return folders[folders.length - 1] as string;
  const name = parts[parts.length - 1] ?? 'tests';
  return (
    name.replace(/\.(spec|test|e2e|setup)?\.?[cm]?[jt]sx?$/i, '').replace(/\.(spec|test)$/i, '') ||
    name
  );
}

export function isBlocked(input: {
  tags?: readonly string[];
  annotations?: readonly { type: string; description?: string | undefined }[];
  reason?: string | undefined;
}): boolean {
  return (
    (input.tags ?? []).some((tag) => /^@?blocked$/i.test(tag)) ||
    (input.annotations ?? []).some((a) => /^(fixme|blocked)$/i.test(a.type)) ||
    /^\s*blocked\b/i.test(input.reason ?? '')
  );
}

/** Values of `--name value` and `--name=value` options in a command line. */
export function optionValues(argv: readonly string[], names: readonly string[]): string[] {
  const values: string[] = [];
  argv.forEach((arg, index) => {
    for (const name of names) {
      if (arg === name && argv[index + 1] !== undefined) values.push(argv[index + 1] as string);
      else if (arg.startsWith(`${name}=`)) values.push(arg.slice(name.length + 1));
    }
  });
  return values;
}

export interface ExecutionTypeInput {
  /** `QAFUNDIX_RUN_TYPE` or the reporter option: wins over everything else. */
  explicit?: string | undefined;
  /** Tag or title filters (`--grep`, `--test-name-pattern`, `--mochaOpts.grep`). */
  filters: readonly string[];
  /** Spec files named on the command line. */
  files: readonly string[];
  /** Tests that were planned. */
  total: number;
  rerun?: boolean;
}

/** Smoke, Sanity, Regression, Feature, Single, Rerun or Full: what kind of run this was. */
export function executionType(input: ExecutionTypeInput): string {
  const explicit = input.explicit?.trim();
  if (explicit) return explicit.charAt(0).toUpperCase() + explicit.slice(1);
  if (input.rerun) return 'Rerun';
  const filter = input.filters.join(' ');
  for (const [tag, name] of [
    ['smoke', 'Smoke'],
    ['sanity', 'Sanity'],
    ['regression', 'Regression'],
  ] as const) {
    if (new RegExp(`@${tag}\\b`, 'i').test(filter)) return name;
  }
  const feature = /@feature[:=-]([\w.-]+)/i.exec(filter);
  if (feature) return `Feature: ${feature[1]}`;
  if (input.total === 1) return 'Single';
  if (input.files.length || filter) return 'Feature';
  return 'Full';
}

/** Run id: local time plus a short random part, e.g. `20261201-115019-4f2a`. */
export function createRunId(date: Date, random = Math.random): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  const suffix = Math.floor(random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return `${stamp}-${suffix}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const rest = totalSeconds % 60;
  return hours ? `${hours}h ${minutes}m ${rest}s` : `${minutes}m ${rest}s`;
}
