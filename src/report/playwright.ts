import { readFileSync, statSync } from 'node:fs';
import { basename, extname, relative } from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';
import type { DashboardOptions } from './context.js';
import { safeUrl } from './context.js';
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
import { displayPath, saveDashboard, type FileCopy } from './save.js';
import type { ReportAttachment, ReportModule, ReportTest, TestStatus } from './types.js';

/** Playwright CLI options that take a value, so their values are not read as file filters. */
const VALUE_OPTIONS = new Set([
  '-c',
  '--config',
  '-g',
  '--grep',
  '--grep-invert',
  '-j',
  '--workers',
  '--project',
  '--reporter',
  '--retries',
  '--repeat-each',
  '--shard',
  '--timeout',
  '--output',
  '--max-failures',
  '--global-timeout',
  '--trace',
  '--tsconfig',
  '--browser',
  '--ui-host',
  '--ui-port',
  '--update-source-method',
  '--test-list',
  '--test-list-invert',
]);
const MAX_EMBEDDED_IMAGE = 3 * 1024 * 1024;

export interface PlaywrightDashboardOptions extends DashboardOptions {
  /** For tests: the command line. Default `process.argv`. */
  argv?: readonly string[];
  /** For tests: environment variables. Default `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** For tests: where messages go. Default the console. */
  log?: (message: string) => void;
}

/** File filters given on the Playwright command line (`npx playwright test cart.spec.ts`). */
export function fileFilters(argv: readonly string[]): string[] {
  const start = argv.indexOf('test');
  if (start < 0) return [];
  const files: string[] = [];
  for (let index = start + 1; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (VALUE_OPTIONS.has(arg)) index += 1;
    else if (!arg.startsWith('-')) files.push(arg);
  }
  return files;
}

function textOf(chunks: readonly (string | Buffer)[]): string {
  return chunks
    .map((chunk) => (typeof chunk === 'string' ? chunk : chunk.toString('utf8')))
    .join('');
}

function statusOf(
  test: TestCase,
  last: TestResult | undefined,
  tags: readonly string[],
): { status: TestStatus; reason?: string } {
  const annotations = test.annotations;
  const note = (type: RegExp) => annotations.find((a) => type.test(a.type))?.description;
  if (!last)
    return {
      status: 'notRun',
      reason: 'Did not run (the run stopped first, or a dependency failed)',
    };
  if (last.status === 'interrupted')
    return { status: 'notRun', reason: 'Interrupted before it finished' };
  if (last.status === 'skipped') {
    const reason = note(/^(skip|fixme|blocked)$/i);
    const blocked = isBlocked({ tags, annotations, reason });
    return {
      status: blocked ? 'blocked' : 'skipped',
      ...(reason ? { reason } : blocked ? { reason: 'Blocked' } : {}),
    };
  }
  const outcome = test.outcome();
  return { status: outcome === 'unexpected' ? 'failed' : 'passed' };
}

/**
 * The QAFundix dashboard for Playwright Test: `reporter: [['qafundix/report/playwright']]`.
 * Web and API projects get it from `defineWebConfig()` / `defineApiConfig()` automatically.
 * Writes `reports/qafundix/latest/index.html` after every run, also when tests fail or the run
 * is stopped.
 */
export default class QafundixPlaywrightReporter implements Reporter {
  readonly #options: PlaywrightDashboardOptions;
  #config: FullConfig | undefined;
  #suite: Suite | undefined;
  #startedAt = new Date();

  constructor(options: PlaywrightDashboardOptions = {}) {
    this.#options = options;
  }

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.#config = config;
    this.#suite = suite;
    this.#startedAt = new Date();
  }

  onEnd(result: FullResult): void {
    const log = this.#options.log ?? ((message: string) => console.log(message));
    try {
      const saved = this.#save(result);
      log(`QAFundix dashboard: ${displayPath(saved.latestHtml, this.#options.cwd)}`);
    } catch (error) {
      log(
        `QAFundix dashboard could not be written: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  #save(result: FullResult) {
    const config = this.#config;
    const env = this.#options.env ?? process.env;
    const argv = this.#options.argv ?? process.argv;
    const root = config?.rootDir ?? this.#options.cwd ?? process.cwd();
    const files: FileCopy[] = [];
    const embed = this.#options.screenshots !== 'none';
    const allTests = this.#suite?.allTests() ?? [];

    const tests = allTests.map((test, index): ReportTest => {
      const last = test.results[test.results.length - 1];
      const tags = [...new Set([...test.tags, ...tagsInTitle(test.title)])];
      const { status, reason } = statusOf(test, last, tags);
      const file = relative(root, test.location.file).split('\\').join('/');
      const titlePath = test.titlePath().slice(3, -1).filter(Boolean);
      const project = test.parent.project()?.name;
      const attachments: ReportAttachment[] = [];
      let logs = last ? textOf(last.stdout) + textOf(last.stderr) : '';

      for (const attachment of last?.attachments ?? []) {
        const { name, contentType, path, body } = attachment;
        if (contentType.startsWith('image/')) {
          if (!embed) continue;
          try {
            const size = body ? body.length : path ? statSync(path).size : 0;
            if (!size || size > MAX_EMBEDDED_IMAGE) continue;
            const data = body ?? readFileSync(path as string);
            attachments.push({
              name,
              contentType,
              dataUri: `data:${contentType};base64,${data.toString('base64')}`,
            });
          } catch {
            // The file was removed after the run; the report still lists the test.
          }
        } else if (contentType.startsWith('text/') && body) {
          logs += `\n--- ${name} ---\n${body.toString('utf8')}`;
        } else if (path) {
          const to = `attachments/${index}-${basename(path)}`;
          files.push({ from: path, to });
          attachments.push({ name: name || basename(path, extname(path)), contentType, path: to });
        }
      }

      const firstError = last?.errors[0];
      const location = firstError?.location ?? last?.error?.location;
      return {
        id: `t${index}`,
        title: cleanTitle(test.title),
        feature: featureFromTags(tags) ?? featureFromFile(file),
        file,
        suite: titlePath.join(' › '),
        ...(project ? { project } : {}),
        status,
        durationMs: last?.duration ?? 0,
        retries: Math.max(0, test.results.length - 1),
        flaky: test.outcome() === 'flaky',
        qaseIds: qaseIdsFrom({ title: test.title, tags, annotations: test.annotations }),
        tags,
        ...(reason ? { reason } : {}),
        ...(status === 'failed' && last
          ? {
              error: {
                message:
                  last.errors
                    .map((error) => error.message ?? error.value ?? '')
                    .filter(Boolean)
                    .join('\n\n') || `Test ${last.status === 'timedOut' ? 'timed out' : 'failed'}`,
                ...(firstError?.stack ? { stack: firstError.stack } : {}),
                ...(location
                  ? {
                      location: `${relative(root, location.file).split('\\').join('/')}:${location.line}`,
                    }
                  : {}),
              },
            }
          : {}),
        ...(logs.trim() ? { logs } : {}),
        attachments,
      };
    });

    const projects = (config?.projects ?? []).filter((project) =>
      allTests.some((test) => test.parent.project()?.name === project.name),
    );
    const module: ReportModule = this.#options.module ?? 'web';
    const browsers = [
      ...new Set(
        projects
          .filter((project) => !/setup|teardown/i.test(project.name))
          .map((project) =>
            String(project.use.browserName ?? project.use.defaultBrowserType ?? project.name),
          ),
      ),
    ];
    const mobile = projects.some((project) => project.use.isMobile);
    const reporterNames = (config?.reporter ?? []).map(([name]) => String(name));
    const commandStart = argv.findIndex((arg) => /playwright/i.test(arg));

    return saveDashboard(
      tests,
      {
        startedAt: this.#startedAt,
        finishedAt: new Date(),
        durationMs: result.duration,
        interrupted: result.status === 'interrupted' || result.status === 'timedout',
        module,
        executionType: executionType({
          explicit: this.#options.executionType ?? env.QAFUNDIX_RUN_TYPE,
          filters: optionValues(argv, ['--grep', '-g']),
          files: fileFilters(argv),
          total: tests.length,
          rerun: argv.includes('--last-failed'),
        }),
        platform: module === 'api' ? 'API' : `Web · ${browsers.join(', ') || 'browser'}`,
        device:
          module === 'api'
            ? `Node.js ${process.version}`
            : `${mobile ? 'Mobile emulation' : 'Desktop'} · ${browsers.length} ${browsers.length === 1 ? 'browser' : 'browsers'}`,
        baseUrl: safeUrl(projects[0]?.use.baseURL),
        command:
          `npx playwright ${argv.slice(commandStart >= 0 ? commandStart + 1 : 2).join(' ')}`.trim(),
        reporterNames,
      },
      { options: this.#options, env, files },
    );
  }
}
