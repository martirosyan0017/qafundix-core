import { relative } from 'node:path';
import type { DashboardOptions } from './context.js';
import {
  cleanTitle,
  executionType,
  featureFromFile,
  featureFromTags,
  isBlocked,
  optionValues,
  qaseIdsFrom,
  tagsInTitle,
} from './model.js';
import { displayPath, saveDashboard } from './save.js';
import type { ReportModule, ReportTest } from './types.js';

/** The parts of Node.js test runner events this reporter reads. */
export interface NodeTestEvent {
  type: string;
  data?: {
    name?: string;
    nesting?: number;
    file?: string;
    skip?: string | boolean;
    todo?: string | boolean;
    details?: {
      duration_ms?: number;
      type?: string;
      error?: { message?: string; stack?: string; cause?: unknown };
    };
  };
}

export interface NodeTestDashboardOptions extends DashboardOptions {
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
}

function errorOf(error: { message?: string; stack?: string; cause?: unknown } | undefined) {
  const cause = error?.cause as { message?: string; stack?: string } | undefined;
  const source = cause && typeof cause === 'object' && cause.message ? cause : error;
  return {
    message: source?.message?.trim() || 'Failed',
    ...(source?.stack ? { stack: source.stack } : {}),
  };
}

/**
 * Collects Node.js test runner events and writes the dashboard when the run ends.
 * Exported for other adapters and tests; the reporter itself is the default export.
 */
export async function collectNodeTestRun(
  source: AsyncIterable<NodeTestEvent>,
  options: NodeTestDashboardOptions = {},
): Promise<string> {
  const startedAt = new Date();
  const cwd = options.cwd ?? process.cwd();
  // Test runner flags such as --test-name-pattern are Node.js options: they are in execArgv.
  const argv = options.argv ?? [...process.execArgv, ...process.argv];
  const env = options.env ?? process.env;
  const tests: ReportTest[] = [];
  const parents = new Map<string, string[]>();
  // Node.js sends `test:summary` when the run finishes; without it the run was stopped.
  let finished = false;

  for await (const event of source) {
    const data = event.data ?? {};
    const fileKey = data.file ?? '';
    if (event.type === 'test:start') {
      const path = parents.get(fileKey) ?? [];
      path.length = data.nesting ?? 0;
      path.push(data.name ?? '');
      parents.set(fileKey, path);
    } else if (event.type === 'test:pass' || event.type === 'test:fail') {
      if (data.details?.type === 'suite') continue;
      const rawTitle = data.name ?? 'Unnamed test';
      const suitePath = (parents.get(fileKey) ?? []).slice(0, data.nesting ?? 0);
      const tags = tagsInTitle([...suitePath, rawTitle].join(' '));
      const file = data.file ? relative(cwd, data.file).split('\\').join('/') : 'tests';
      const skipped = data.skip !== undefined && data.skip !== false;
      const todo = data.todo !== undefined && data.todo !== false;
      const reason =
        typeof data.skip === 'string'
          ? data.skip
          : typeof data.todo === 'string'
            ? `To do: ${data.todo}`
            : todo
              ? 'To do'
              : undefined;
      const blocked = skipped && isBlocked({ tags, reason });
      const failed = event.type === 'test:fail' && !todo;
      tests.push({
        id: `t${tests.length}`,
        title: cleanTitle(rawTitle),
        feature: featureFromTags(tags) ?? featureFromFile(file),
        file,
        suite: suitePath.map(cleanTitle).join(' › '),
        status: failed ? 'failed' : blocked ? 'blocked' : skipped || todo ? 'skipped' : 'passed',
        durationMs: Math.round(data.details?.duration_ms ?? 0),
        retries: 0,
        flaky: false,
        qaseIds: qaseIdsFrom({ title: rawTitle, tags }),
        tags,
        ...(reason && (skipped || todo) ? { reason } : {}),
        ...(failed ? { error: errorOf(data.details?.error) } : {}),
        attachments: [],
      });
    } else if (event.type === 'test:summary') {
      finished = true;
    }
  }

  const module: ReportModule = options.module ?? 'database';
  try {
    const saved = saveDashboard(
      tests,
      {
        startedAt,
        finishedAt: new Date(),
        interrupted: !finished,
        module,
        executionType: executionType({
          explicit: options.executionType ?? env.QAFUNDIX_RUN_TYPE,
          filters: optionValues(argv, ['--test-name-pattern']),
          files: [],
          total: tests.length,
        }),
        platform: module === 'database' ? 'Database · PostgreSQL' : 'Node.js',
        device: `Node.js ${process.version}`,
        reporterNames: [],
      },
      { options: { ...options, cwd }, env },
    );
    return `QAFundix dashboard: ${displayPath(saved.latestHtml, cwd)}\n`;
  } catch (error) {
    // A report problem must never change the test result.
    return `QAFundix dashboard could not be written: ${error instanceof Error ? error.message : String(error)}\n`;
  }
}

/**
 * The QAFundix dashboard for the Node.js test runner:
 * `node --test --test-reporter=qafundix/report/node-test --test-reporter-destination=stdout`.
 */
export default async function* qafundixNodeTestReporter(
  source: AsyncIterable<NodeTestEvent>,
): AsyncGenerator<string> {
  yield await collectNodeTestRun(source);
}
