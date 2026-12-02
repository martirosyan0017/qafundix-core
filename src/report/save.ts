import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import {
  DEFAULT_OUTPUT_DIR,
  ciInfo,
  environmentName,
  osLabel,
  resolveBranding,
  resolveOptions,
  resolveQase,
  type DashboardOptions,
} from './context.js';
import { computeStats, createRunId, runStatus } from './model.js';
import { createRedactor, stripAnsi } from './redact.js';
import { renderDashboard } from './render.js';
import type { HistoryEntry, ReportModule, ReportTest, TestReport } from './types.js';

export const GENERATOR = 'QAFundix Ecosystem';
const MAX_LOG_CHARACTERS = 20_000;

/** What a test runner adapter knows about the run. */
export interface RunFacts {
  startedAt: Date;
  finishedAt: Date;
  /** Wall-clock duration; defaults to finishedAt − startedAt. */
  durationMs?: number;
  interrupted: boolean;
  module: ReportModule;
  executionType: string;
  platform: string;
  device: string;
  baseUrl?: string | undefined;
  command?: string | undefined;
  /** Names of the configured reporters, to see whether a Qase reporter is set up. */
  reporterNames?: readonly string[];
}

/** A file to copy next to the report, e.g. a video or trace; `to` is relative to the run folder. */
export interface FileCopy {
  from: string;
  to: string;
}

export interface SavedDashboard {
  report: TestReport;
  /** The run's own folder: `<outputDir>/runs/<date>/<run id>`. */
  runDir: string;
  html: string;
  latestHtml: string;
}

export interface SaveContext {
  options?: DashboardOptions;
  env?: NodeJS.ProcessEnv;
  files?: readonly FileCopy[];
  warn?: (message: string) => void;
  /** For tests: a fixed run id. */
  runId?: string;
}

function readHistory(file: string): HistoryEntry[] {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return Array.isArray(value) ? (value as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function clean(text: string | undefined, redact: (text: string) => string, limit?: number) {
  if (text === undefined) return undefined;
  const value = redact(stripAnsi(text)).trimEnd();
  if (!value) return undefined;
  return limit && value.length > limit
    ? `${value.slice(0, limit)}\n… ${value.length - limit} more characters cut`
    : value;
}

/** Redacts every free-text field of a test. */
export function redactTest(test: ReportTest, redact: (text: string) => string): ReportTest {
  const error = test.error
    ? {
        message: clean(test.error.message, redact) ?? 'Failed',
        ...(test.error.stack ? { stack: clean(test.error.stack, redact) as string } : {}),
        ...(test.error.location ? { location: test.error.location } : {}),
      }
    : undefined;
  const logs = clean(test.logs, redact, MAX_LOG_CHARACTERS);
  const reason = clean(test.reason, redact);
  const result: ReportTest = {
    ...test,
    title: redact(test.title),
    suite: redact(test.suite),
    attachments: test.attachments.map((a) => ({ ...a, name: redact(a.name) })),
  };
  delete result.error;
  delete result.logs;
  delete result.reason;
  return {
    ...result,
    ...(error ? { error } : {}),
    ...(logs ? { logs } : {}),
    ...(reason ? { reason } : {}),
  };
}

/**
 * Builds the report from a runner's results and writes it:
 *
 * - `<outputDir>/runs/<YYYY-MM-DD>/<run id>/index.html` and `results.json` (kept as history)
 * - `<outputDir>/latest/index.html` and `results.json` (always the newest run)
 * - `<outputDir>/history.json` (one line per run, newest first)
 *
 * Every text field is redacted before it is written. Returns the paths and the report.
 */
export function saveDashboard(
  tests: readonly ReportTest[],
  facts: RunFacts,
  context: SaveContext = {},
): SavedDashboard {
  const env = context.env ?? process.env;
  const warn = context.warn ?? ((message: string) => console.warn(`QAFundix report: ${message}`));
  const options = resolveOptions({ module: facts.module, ...context.options }, env);
  const redact = createRedactor(options.redact);
  const outputDir = resolve(options.cwd, options.outputDir ?? DEFAULT_OUTPUT_DIR);

  const safeTests = tests.map((test) => redactTest(test, redact));
  const stats = computeStats(safeTests);
  const runId = context.runId ?? createRunId(facts.startedAt);
  const relativeRun = `runs/${localDate(facts.startedAt)}/${runId}`;
  const runDir = join(outputDir, ...relativeRun.split('/'));
  const durationMs = facts.durationMs ?? facts.finishedAt.getTime() - facts.startedAt.getTime();

  const report: TestReport = {
    schemaVersion: 1,
    generator: GENERATOR,
    branding: resolveBranding(options, warn),
    run: {
      runId,
      startedAt: facts.startedAt.toISOString(),
      finishedAt: facts.finishedAt.toISOString(),
      durationMs: Math.max(0, durationMs),
      status: runStatus(stats, facts.interrupted),
      interrupted: facts.interrupted,
      executionType: options.executionType?.trim() || facts.executionType,
      module: options.module ?? facts.module,
      environment: environmentName(env, options),
      platform: options.platform?.trim() || facts.platform,
      device: options.device?.trim() || facts.device,
      os: osLabel(),
      ...ciInfo(env),
      ...(facts.baseUrl ? { baseUrl: facts.baseUrl } : {}),
      ...(facts.command ? { command: redact(facts.command) } : {}),
    },
    qase: resolveQase(env, options, facts.reporterNames),
    stats,
    tests: safeTests,
    history: [],
  };

  mkdirSync(runDir, { recursive: true });
  for (const file of context.files ?? []) {
    try {
      const target = join(runDir, ...file.to.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(file.from, target);
    } catch {
      warn(`Could not copy ${basename(file.from)} into the report.`);
    }
  }

  const historyFile = join(outputDir, 'history.json');
  const entry: HistoryEntry = {
    runId,
    startedAt: report.run.startedAt,
    status: report.run.status,
    interrupted: report.run.interrupted,
    executionType: report.run.executionType,
    durationMs: report.run.durationMs,
    stats,
    path: relativeRun,
  };
  let history = [entry, ...readHistory(historyFile).filter((item) => item.runId !== runId)].sort(
    (a, b) => b.startedAt.localeCompare(a.startedAt),
  );
  const keep = options.keepRuns ?? 0;
  if (keep > 0 && history.length > keep) {
    for (const old of history.slice(keep)) {
      const folder = resolve(outputDir, old.path);
      // Only ever delete run folders inside this report folder.
      if (old.path.startsWith('runs/') && folder.startsWith(join(outputDir, 'runs') + sep)) {
        rmSync(folder, { recursive: true, force: true });
      }
    }
    history = history.slice(0, keep);
  }
  report.history = history.slice(0, 30);

  const json = `${JSON.stringify(report, null, 2)}\n`;
  const runDepth = relativeRun.split('/').length;
  const html = join(runDir, 'index.html');
  writeFileSync(html, renderDashboard(report, { rootPrefix: '../'.repeat(runDepth) }));
  writeFileSync(join(runDir, 'results.json'), json);

  const latestDir = join(outputDir, 'latest');
  mkdirSync(latestDir, { recursive: true });
  const latestHtml = join(latestDir, 'index.html');
  writeFileSync(
    latestHtml,
    renderDashboard(report, { assetBase: `../${relativeRun}/`, rootPrefix: '../' }),
  );
  writeFileSync(join(latestDir, 'results.json'), json);
  writeFileSync(historyFile, `${JSON.stringify(history, null, 2)}\n`);

  return { report, runDir, html, latestHtml };
}

/** Path relative to the current folder, with forward slashes, for console messages. */
export function displayPath(file: string, cwd = process.cwd()): string {
  const path = relative(cwd, file);
  return (path && !path.startsWith('..') ? path : file).split(sep).join('/');
}
