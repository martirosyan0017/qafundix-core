import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FullConfig, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { afterEach, describe, expect, it } from 'vitest';
import { openInBrowser, runReport } from '../../src/cli/commands/report.js';
import { run } from '../../src/cli/run.js';
import {
  findJUnitFiles,
  parseXml,
  testsFromJUnit,
  writeJUnitDashboard,
} from '../../src/report/junit.js';
import qafundixNodeTestReporter, {
  collectNodeTestRun,
  type NodeTestEvent,
} from '../../src/report/node-test.js';
import QafundixPlaywrightReporter, { fileFilters } from '../../src/report/playwright.js';
import type { TestReport } from '../../src/report/types.js';

const temp: string[] = [];
const project = () => {
  const dir = mkdtempSync(join(tmpdir(), 'qafundix-adapter-'));
  temp.push(dir);
  writeFileSync(join(dir, 'package.json'), '{"name":"adapter-tests"}');
  return dir;
};
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const latest = (dir: string): TestReport =>
  JSON.parse(readFileSync(join(dir, 'reports/qafundix/latest/results.json'), 'utf8')) as TestReport;

function result(over: Partial<TestResult>): TestResult {
  return {
    status: 'passed',
    duration: 100,
    errors: [],
    attachments: [],
    stdout: [],
    stderr: [],
    retry: 0,
    ...over,
  } as unknown as TestResult;
}

function testCase(
  dir: string,
  over: {
    title: string;
    file?: string;
    project?: string;
    tags?: string[];
    annotations?: { type: string; description?: string }[];
    results?: TestResult[];
    outcome?: ReturnType<TestCase['outcome']>;
    describe?: string;
  },
): TestCase {
  const file = join(dir, over.file ?? 'tests/cart/cart.spec.ts');
  const projectName = over.project ?? 'chromium';
  return {
    title: over.title,
    tags: over.tags ?? [],
    annotations: over.annotations ?? [],
    results: over.results ?? [],
    location: { file, line: 1, column: 1 },
    outcome: () => over.outcome ?? 'expected',
    titlePath: () => [
      '',
      projectName,
      'cart.spec.ts',
      ...(over.describe ? [over.describe] : []),
      over.title,
    ],
    parent: { project: () => ({ name: projectName }) },
  } as unknown as TestCase;
}

describe('Playwright dashboard reporter', () => {
  it('turns Playwright results into the dashboard', () => {
    const dir = project();
    const shot = join(dir, 'shot.png');
    const trace = join(dir, 'trace.zip');
    writeFileSync(shot, Buffer.from('89504e47', 'hex'));
    writeFileSync(trace, 'zip');
    const tests = [
      testCase(dir, {
        title: 'Add to cart @smoke @qase:11',
        describe: 'Cart',
        results: [result({ stdout: ['hello ', Buffer.from('world')] })],
      }),
      testCase(dir, {
        title: 'Pay',
        annotations: [{ type: 'QaseID', description: '12' }],
        outcome: 'unexpected',
        results: [
          result({
            status: 'failed',
            errors: [
              {
                message: 'expected 1 password=hunter2',
                stack: 'Error: at pay',
                location: { file: join(dir, 'tests/cart/cart.spec.ts'), line: 9, column: 2 },
              },
            ],
            attachments: [
              { name: 'screenshot', contentType: 'image/png', path: shot },
              { name: 'inline', contentType: 'image/png', body: Buffer.from('png') },
              { name: 'empty', contentType: 'image/png', body: Buffer.alloc(0) },
              { name: 'gone', contentType: 'image/png', path: join(dir, 'gone.png') },
              { name: 'trace', contentType: 'application/zip', path: trace },
              { name: 'note', contentType: 'text/plain', body: Buffer.from('a note') },
            ],
          }),
        ],
      }),
      testCase(dir, {
        title: 'Times out',
        outcome: 'unexpected',
        results: [result({ status: 'timedOut' })],
      }),
      testCase(dir, {
        title: 'Flaky',
        outcome: 'flaky',
        results: [result({ status: 'failed' }), result({})],
      }),
      testCase(dir, {
        title: 'Skipped',
        results: [result({ status: 'skipped' })],
        annotations: [{ type: 'skip', description: 'No sandbox' }],
        outcome: 'skipped',
      }),
      testCase(dir, {
        title: 'Fixme',
        results: [result({ status: 'skipped' })],
        annotations: [{ type: 'fixme' }],
        outcome: 'skipped',
      }),
      testCase(dir, {
        title: 'Blocked @blocked',
        results: [result({ status: 'skipped' })],
        outcome: 'skipped',
      }),
      testCase(dir, {
        title: 'Plain skip',
        results: [result({ status: 'skipped' })],
        outcome: 'skipped',
      }),
      testCase(dir, { title: 'Stopped', results: [result({ status: 'interrupted' })] }),
      testCase(dir, { title: 'Never ran', project: 'setup' }),
    ];
    const config = {
      rootDir: dir,
      reporter: [['list'], ['playwright-qase-reporter', {}]],
      projects: [
        {
          name: 'chromium',
          use: { browserName: 'chromium', baseURL: 'https://shop.test/?k=1', isMobile: true },
        },
        { name: 'setup', use: {} },
        { name: 'unused', use: {} },
      ],
    } as unknown as FullConfig;
    const messages: string[] = [];
    const reporter = new QafundixPlaywrightReporter({
      cwd: dir,
      env: {},
      argv: [
        'node',
        '/x/playwright/cli.js',
        'test',
        '--grep',
        '@smoke',
        '--project',
        'chromium',
        'cart.spec.ts',
      ],
      log: (m) => messages.push(m),
    });
    expect(reporter.printsToStdio()).toBe(false);
    reporter.onBegin(config, { allTests: () => tests } as unknown as Suite);
    reporter.onEnd({ status: 'interrupted', startTime: new Date(), duration: 4321 });

    expect(messages).toEqual(['QAFundix dashboard: reports/qafundix/latest/index.html']);
    const report = latest(dir);
    expect(report.run).toMatchObject({
      executionType: 'Smoke',
      platform: 'Web · chromium',
      device: 'Mobile emulation · 1 browser',
      baseUrl: 'https://shop.test',
      interrupted: true,
      status: 'failed',
      durationMs: 4321,
      command: 'npx playwright test --grep @smoke --project chromium cart.spec.ts',
    });
    expect(report.qase.state).toBe('off');
    expect(report.tests.map((t) => t.status)).toEqual([
      'passed',
      'failed',
      'failed',
      'passed',
      'skipped',
      'blocked',
      'blocked',
      'skipped',
      'notRun',
      'notRun',
    ]);
    const [first, pay, timeout, flaky, skipped, fixme, blocked] = report.tests;
    expect(first).toMatchObject({
      title: 'Add to cart',
      suite: 'Cart',
      qaseIds: ['11'],
      feature: 'cart',
      logs: 'hello world',
    });
    expect(pay?.qaseIds).toEqual(['12']);
    expect(pay?.error).toEqual({
      message: 'expected 1 password=[REDACTED]',
      stack: 'Error: at pay',
      location: 'tests/cart/cart.spec.ts:9',
    });
    expect(pay?.attachments.map((a) => a.name)).toEqual(['screenshot', 'inline', 'trace']);
    expect(pay?.logs).toContain('a note');
    expect(timeout?.error?.message).toBe('Test timed out');
    expect(flaky).toMatchObject({ flaky: true, retries: 1 });
    expect(skipped?.reason).toBe('No sandbox');
    expect(fixme?.reason).toBe('Blocked');
    expect(blocked?.title).toBe('Blocked');
    expect(
      readFileSync(
        // Run folders are named by local date; history records the folder.
        join(dir, 'reports/qafundix', report.history[0]?.path ?? '', 'attachments/1-trace.zip'),
        'utf8',
      ),
    ).toBe('zip');
  });

  it('works for API projects, without screenshots and without a run', () => {
    const dir = project();
    const reporter = new QafundixPlaywrightReporter({
      cwd: dir,
      env: {},
      argv: ['node', 'pw'],
      module: 'api',
      screenshots: 'none',
      log: () => undefined,
    });
    reporter.onEnd({ status: 'passed', startTime: new Date(), duration: 1 });
    expect(latest(dir).run).toMatchObject({
      platform: 'API',
      executionType: 'Full',
      command: 'npx playwright',
    });
  });

  it('reports a write error instead of breaking the test run', () => {
    const dir = project();
    writeFileSync(join(dir, 'reports'), 'a file where a folder should be');
    const messages: string[] = [];
    new QafundixPlaywrightReporter({
      cwd: dir,
      env: {},
      argv: [],
      log: (m) => messages.push(m),
    }).onEnd({
      status: 'passed',
      startTime: new Date(),
      duration: 1,
    });
    expect(messages[0]).toMatch(/^QAFundix dashboard could not be written: /);
  });

  it('finds spec files on the command line', () => {
    expect(
      fileFilters(['node', 'pw', 'test', '-c', 'x.config.ts', 'login', '--headed', 'cart.spec.ts']),
    ).toEqual(['login', 'cart.spec.ts']);
    expect(fileFilters(['node', 'pw', 'show-report'])).toEqual([]);
  });
});

const JUNIT = `<?xml version="1.0" encoding="UTF-8"?>
<!-- written by a runner -->
<testsuites>
  <testsuite name="Login @feature:auth" file="test/specs/login.e2e.ts">
    <properties><property name="capabilities" value="Android · Pixel 8"/></properties>
    <testcase name="signs in @qase:21" classname="Login" time="1.5"><system-out><![CDATA[otp=123456]]></system-out></testcase>
    <testcase name="wrong password &amp; error" classname="Login" time="0.5">
      <failure message="expected &quot;Error&quot;">AssertionError: expected &#34;Error&#34; &#x26; more
    at login.e2e.ts:9</failure>
    </testcase>
    <testcase name="blocked one" time="0"><skipped message="blocked: backend down"/></testcase>
    <testcase name="skipped one" time="0"><skipped/></testcase>
    <testcase name="crashes" time="0"><error>Boom</error></testcase>
    <testcase name="unknown entity &bogus;"/>
  </testsuite>
  <testsuite name="tests">
    <testcase classname="tests" name="plain"/>
  </testsuite>
</testsuites>`;

describe('JUnit dashboard', () => {
  it('reads JUnit XML from any runner', () => {
    expect(parseXml('<a x="1"><b/>text</a></extra>').children[0]).toMatchObject({
      name: 'a',
      attributes: { x: '1' },
      text: 'text',
    });
    const { tests, info } = testsFromJUnit(JUNIT, '/project');
    expect(info.device).toBe('Android · Pixel 8');
    expect(tests.map((t) => t.status)).toEqual([
      'passed',
      'failed',
      'blocked',
      'skipped',
      'failed',
      'passed',
      'passed',
    ]);
    expect(tests[0]).toMatchObject({
      title: 'signs in',
      feature: 'auth',
      qaseIds: ['21'],
      durationMs: 1500,
      file: 'test/specs/login.e2e.ts',
      suite: 'Login',
    });
    expect(tests[1]?.title).toBe('wrong password & error');
    expect(tests[1]?.error).toEqual({
      message: 'expected "Error"',
      stack: 'AssertionError: expected "Error" & more\n    at login.e2e.ts:9',
    });
    expect(tests[2]?.reason).toBe('blocked: backend down');
    expect(tests[4]?.error).toEqual({ message: 'Boom' });
    expect(tests[5]?.title).toBe('unknown entity &bogus;');
    expect(tests[6]).toMatchObject({ file: 'tests', suite: '' });
  });

  it('writes the Mobile dashboard with failure screenshots from this run only', () => {
    const dir = project();
    const since = new Date(Date.now() - 60_000);
    mkdirSync(join(dir, 'reports/junit'), { recursive: true });
    mkdirSync(join(dir, 'reports/failures'), { recursive: true });
    writeFileSync(join(dir, 'reports/junit/wdio-0-0.xml'), JUNIT);
    writeFileSync(join(dir, 'reports/junit/old.xml'), JUNIT);
    writeFileSync(join(dir, 'reports/junit/notes.txt'), 'x');
    const old = (since.getTime() - 3_600_000) / 1000;
    utimesSync(join(dir, 'reports/junit/old.xml'), old, old);
    writeFileSync(join(dir, 'reports/failures/wrong-password-error-1.png'), 'png');
    writeFileSync(join(dir, 'reports/failures/wrong-password-error-0.png'), 'png');
    utimesSync(join(dir, 'reports/failures/wrong-password-error-0.png'), old, old);

    const saved = writeJUnitDashboard({
      junit: 'reports/junit',
      failuresDir: 'reports/failures',
      module: 'mobile',
      since,
      cwd: dir,
      env: {},
      argv: ['wdio', '--mochaOpts.grep', '@regression'],
      platform: 'Android',
      device: 'Pixel 8',
    });
    const report = latest(dir);
    expect(saved?.report.stats.total).toBe(7);
    expect(report.run).toMatchObject({
      module: 'mobile',
      executionType: 'Regression',
      platform: 'Android',
      device: 'Pixel 8',
    });
    expect(report.tests[1]?.attachments).toHaveLength(1);
    expect(report.tests[0]?.logs).toBe('otp=[REDACTED]');
    expect(writeJUnitDashboard({ junit: 'nowhere', cwd: dir })).toBeUndefined();
  });

  it('finds files and defaults the start time', () => {
    const dir = project();
    writeFileSync(join(dir, 'junit.xml'), JUNIT);
    expect(findJUnitFiles(join(dir, 'junit.xml'))).toHaveLength(1);
    expect(findJUnitFiles(join(dir, 'none'))).toEqual([]);
    const saved = writeJUnitDashboard({
      junit: 'junit.xml',
      cwd: dir,
      env: {},
      argv: [],
      screenshots: 'none',
      failuresDir: 'x',
    });
    expect(saved?.report.run).toMatchObject({
      module: 'other',
      platform: 'Tests',
      device: 'Android · Pixel 8',
    });
  });
});

async function* events(list: NodeTestEvent[]) {
  for (const event of list) yield event;
}

describe('Node.js test runner dashboard', () => {
  const file = (dir: string) => join(dir, 'tests', 'customers.test.ts');
  const stream = (dir: string, finished: boolean): NodeTestEvent[] => [
    { type: 'test:start', data: { name: 'customers @feature:crm', nesting: 0, file: file(dir) } },
    { type: 'test:start', data: { name: 'creates @smoke @qase:31', nesting: 1, file: file(dir) } },
    {
      type: 'test:pass',
      data: {
        name: 'creates @smoke @qase:31',
        nesting: 1,
        file: file(dir),
        details: { duration_ms: 12.4 },
      },
    },
    {
      type: 'test:fail',
      data: {
        name: 'rejects',
        nesting: 1,
        file: file(dir),
        details: {
          duration_ms: 3,
          error: {
            message: 'test failed',
            cause: { message: 'expected 2 got 3', stack: 'AssertionError: at db' },
          },
        },
      },
    },
    {
      type: 'test:fail',
      data: {
        name: 'plain error',
        nesting: 1,
        file: file(dir),
        details: { error: { message: 'outer', stack: 'Error: outer' } },
      },
    },
    { type: 'test:fail', data: { name: 'no details', nesting: 1, file: file(dir) } },
    {
      type: 'test:pass',
      data: { name: 'skipped', nesting: 1, file: file(dir), skip: 'needs replica' },
    },
    {
      type: 'test:pass',
      data: { name: 'blocked', nesting: 1, file: file(dir), skip: 'Blocked by DB-7' },
    },
    { type: 'test:pass', data: { name: 'skip flag', nesting: 1, file: file(dir), skip: true } },
    { type: 'test:fail', data: { name: 'todo', nesting: 1, file: file(dir), todo: 'later' } },
    { type: 'test:pass', data: { name: 'todo flag', nesting: 1, file: file(dir), todo: true } },
    {
      type: 'test:pass',
      data: {
        name: 'customers @feature:crm',
        nesting: 0,
        file: file(dir),
        details: { type: 'suite' },
      },
    },
    { type: 'test:pass', data: { name: 'no file' } },
    { type: 'test:diagnostic' },
    ...(finished ? [{ type: 'test:summary' }] : []),
  ];

  it('collects events into the dashboard', async () => {
    const dir = project();
    const line = await collectNodeTestRun(events(stream(dir, true)), {
      cwd: dir,
      env: {},
      argv: ['node', '--test', '--test-name-pattern=@smoke'],
    });
    expect(line).toBe('QAFundix dashboard: reports/qafundix/latest/index.html\n');
    const report = latest(dir);
    expect(report.run).toMatchObject({
      module: 'database',
      executionType: 'Smoke',
      interrupted: false,
      platform: 'Database · PostgreSQL',
    });
    expect(report.tests.map((t) => t.status)).toEqual([
      'passed',
      'failed',
      'failed',
      'failed',
      'skipped',
      'blocked',
      'skipped',
      'skipped',
      'skipped',
      'passed',
    ]);
    expect(report.tests[0]).toMatchObject({
      title: 'creates',
      suite: 'customers',
      feature: 'crm',
      qaseIds: ['31'],
      durationMs: 12,
      file: 'tests/customers.test.ts',
    });
    expect(report.tests[1]?.error).toEqual({
      message: 'expected 2 got 3',
      stack: 'AssertionError: at db',
    });
    expect(report.tests[2]?.error).toEqual({ message: 'outer', stack: 'Error: outer' });
    expect(report.tests[3]?.error).toEqual({ message: 'Failed' });
    expect(report.tests[4]?.reason).toBe('needs replica');
    expect(report.tests[7]?.reason).toBe('To do: later');
    expect(report.tests[8]?.reason).toBe('To do');
    expect(report.tests[9]).toMatchObject({ title: 'no file', file: 'tests' });
  });

  it('marks a run without a summary as interrupted', async () => {
    const dir = project();
    await collectNodeTestRun(events(stream(dir, false)), {
      cwd: dir,
      env: {},
      argv: [],
      module: 'other',
    });
    expect(latest(dir).run).toMatchObject({
      interrupted: true,
      status: 'failed',
      platform: 'Node.js',
    });
  });

  it('is a Node.js reporter: an async generator over the events', async () => {
    const dir = project();
    const cwd = process.cwd();
    process.chdir(dir);
    try {
      const lines: string[] = [];
      for await (const line of qafundixNodeTestReporter(events([{ type: 'test:summary' }])))
        lines.push(line);
      expect(lines).toEqual(['QAFundix dashboard: reports/qafundix/latest/index.html\n']);
    } finally {
      process.chdir(cwd);
    }
  });
});

describe('qafundix report', () => {
  const io = () => {
    const out: string[] = [];
    const err: string[] = [];
    const opened: string[] = [];
    return {
      out,
      err,
      opened,
      write: (t: string) => void out.push(t),
      writeError: (t: string) => void err.push(t),
      openFile: (f: string) => void opened.push(f),
    };
  };

  it('shows and opens the latest dashboard', () => {
    const dir = project();
    const a = io();
    expect(runReport({ cwd: dir, env: {}, ...a })).toBe(1);
    expect(a.err[0]).toMatch(/No dashboard yet \(reports\/qafundix\/latest\/index.html\)/);
    writeFileSync(join(dir, 'junit.xml'), JUNIT);
    const b = io();
    expect(
      runReport({ cwd: dir, env: {}, junit: 'junit.xml', module: 'mobile', open: true, ...b }),
    ).toBe(0);
    expect(b.out).toEqual(['QAFundix dashboard: reports/qafundix/latest/index.html\n']);
    expect(b.opened[0]).toMatch(/latest[\\/]index\.html$/);
    const c = io();
    expect(runReport({ cwd: dir, env: {}, ...c })).toBe(0);
    expect(c.opened).toEqual([]);
  });

  it('explains wrong input', () => {
    const dir = project();
    const a = io();
    expect(runReport({ cwd: dir, env: {}, junit: 'x.xml', module: 'desktop', ...a })).toBe(1);
    expect(a.err[0]).toMatch(/Unknown module "desktop"/);
    const b = io();
    expect(runReport({ cwd: dir, env: { QAFUNDIX_REPORT_DIR: 'out' }, junit: 'x.xml', ...b })).toBe(
      1,
    );
    expect(b.err[0]).toMatch(/No JUnit XML found at x.xml/);
  });

  it('runs from the CLI', async () => {
    const dir = project();
    writeFileSync(join(dir, 'junit.xml'), JUNIT);
    const a = io();
    const base = { cwd: dir, isTTY: false, env: {}, write: a.write, writeError: a.writeError };
    const environment = {
      ...base,
      argv: ['report', '--junit', 'junit.xml', '--open'],
      openFile: a.openFile,
    };
    expect(await run(environment, import.meta.dirname)).toBe(0);
    expect(a.opened).toHaveLength(1);
    expect(await run({ ...environment, argv: ['report', 'extra'] }, import.meta.dirname)).toBe(1);
    expect(a.err.join('')).toMatch(/Unexpected arguments: extra/);
    expect(await run({ ...base, argv: ['report'] }, import.meta.dirname)).toBe(0);
  });

  it('opens files with the system app', () => {
    // A harmless command on every platform: the exit code is not awaited.
    expect(() => openInBrowser('nothing-to-open.html', 'aix' as NodeJS.Platform)).not.toThrow();
  });
});

describe('report failures never break a run', () => {
  it('returns a message from the Node.js reporter', async () => {
    const dir = project();
    writeFileSync(join(dir, 'reports'), 'a file where a folder should be');
    const line = await collectNodeTestRun(events([{ type: 'test:summary' }]), {
      cwd: dir,
      env: {},
      argv: [],
    });
    expect(line).toMatch(/^QAFundix dashboard could not be written: /);
  });
});
