import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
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
import { saveDashboard, type SavedDashboard } from './save.js';
import type { ReportAttachment, ReportModule, ReportTest } from './types.js';

interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

function decode(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code =
        entity[1]?.toLowerCase() === 'x'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** A small XML reader for JUnit files: elements, attributes, text and CDATA. */
export function parseXml(xml: string): XmlElement {
  const root: XmlElement = { name: '#root', attributes: {}, children: [], text: '' };
  const stack = [root];
  const token =
    /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const match of xml.matchAll(token)) {
    const current = stack[stack.length - 1] as XmlElement;
    const [, cdata, closing, opening, attributes, selfClosing, text] = match;
    if (cdata !== undefined) current.text += cdata;
    else if (text !== undefined) current.text += decode(text);
    else if (closing !== undefined) {
      if (stack.length > 1) stack.pop();
    } else if (opening !== undefined) {
      const element: XmlElement = { name: opening, attributes: {}, children: [], text: '' };
      for (const [, key, double, single] of (attributes ?? '').matchAll(
        /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
      )) {
        element.attributes[key as string] = decode(double ?? single ?? '');
      }
      current.children.push(element);
      if (!selfClosing) stack.push(element);
    }
  }
  return root;
}

function descendants(element: XmlElement, name: string): XmlElement[] {
  const found: XmlElement[] = [];
  for (const child of element.children) {
    if (child.name === name) found.push(child);
    found.push(...descendants(child, name));
  }
  return found;
}

export interface JUnitSuiteInfo {
  /** Device or capability label found in WebdriverIO JUnit properties. */
  device?: string;
}

/** Tests from one JUnit XML document (WebdriverIO, Node.js, Mocha, Jest, pytest, Maven…). */
export function testsFromJUnit(
  xml: string,
  cwd = process.cwd(),
): { tests: ReportTest[]; info: JUnitSuiteInfo } {
  const tests: ReportTest[] = [];
  const info: JUnitSuiteInfo = {};
  for (const suite of descendants(parseXml(xml), 'testsuite')) {
    const properties = Object.fromEntries(
      descendants(suite, 'property').map((p) => [
        p.attributes.name ?? '',
        p.attributes.value ?? '',
      ]),
    );
    if (!info.device && properties.capabilities) info.device = properties.capabilities;
    const suiteFile = suite.attributes.file ?? properties.file;
    for (const testcase of suite.children.filter((child) => child.name === 'testcase')) {
      const rawTitle = testcase.attributes.name ?? 'Unnamed test';
      const tags = tagsInTitle(`${rawTitle} ${suite.attributes.name ?? ''}`);
      const fileAttribute = testcase.attributes.file ?? suiteFile;
      const file = fileAttribute
        ? relative(cwd, resolve(cwd, fileAttribute)).split('\\').join('/')
        : (testcase.attributes.classname ?? suite.attributes.name ?? 'tests');
      const failure = testcase.children.find(
        (child) => child.name === 'failure' || child.name === 'error',
      );
      const skipped = testcase.children.find((child) => child.name === 'skipped');
      const output = testcase.children
        .filter((child) => child.name === 'system-out' || child.name === 'system-err')
        .map((child) => child.text)
        .join('\n');
      const skipReason = skipped?.attributes.message ?? (skipped?.text.trim() || undefined);
      const blocked = skipped !== undefined && isBlocked({ tags, reason: skipReason });
      const suiteName = cleanTitle(suite.attributes.name ?? testcase.attributes.classname ?? '');
      const failureText = failure?.text.trim();
      const message =
        failure?.attributes.message?.trim() || failureText?.split('\n')[0] || 'Failed';
      tests.push({
        id: `t${tests.length}`,
        title: cleanTitle(rawTitle),
        feature: featureFromTags(tags) ?? featureFromFile(file),
        file,
        suite: suiteName === file ? '' : suiteName,
        status: failure ? 'failed' : skipped ? (blocked ? 'blocked' : 'skipped') : 'passed',
        durationMs: Math.round(Number(testcase.attributes.time ?? 0) * 1000) || 0,
        retries: 0,
        flaky: false,
        qaseIds: qaseIdsFrom({ title: rawTitle, tags }),
        tags,
        ...(skipped && skipReason ? { reason: skipReason } : {}),
        ...(failure
          ? {
              error: {
                message,
                ...(failureText && failureText !== message ? { stack: failureText } : {}),
              },
            }
          : {}),
        ...(output.trim() ? { logs: output } : {}),
        attachments: [],
      });
    }
  }
  return { tests: tests.map((test, index) => ({ ...test, id: `t${index}` })), info };
}

/** JUnit files: one file, or every `.xml` file in a folder (optionally only those changed since a time). */
export function findJUnitFiles(path: string, since?: Date): string[] {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path)
    .filter((name) => /\.xml$/i.test(name))
    .map((name) => join(path, name))
    .filter(
      (file) =>
        statSync(file).isFile() && (!since || statSync(file).mtimeMs >= since.getTime() - 1000),
    )
    .sort();
}

/** Same file-name rule as `saveFailureArtifacts` in qafundix/mobile. */
function artifactPrefix(title: string): string {
  return (
    title
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'test'
  );
}

function failureScreenshots(dir: string, title: string, since?: Date): ReportAttachment[] {
  if (!existsSync(dir)) return [];
  const prefix = `${artifactPrefix(title)}-`;
  return readdirSync(dir)
    .filter((name) => name.startsWith(prefix) && /\.png$/i.test(name))
    .map((name) => join(dir, name))
    .filter((file) => !since || statSync(file).mtimeMs >= since.getTime() - 1000)
    .filter((file) => statSync(file).size <= 3 * 1024 * 1024)
    .map((file) => ({
      name: 'Failure screenshot',
      contentType: 'image/png',
      dataUri: `data:image/png;base64,${readFileSync(file).toString('base64')}`,
    }));
}

export interface JUnitDashboardOptions extends DashboardOptions {
  /** JUnit XML file or folder. */
  junit: string;
  module?: ReportModule;
  /** Only read files written since this time (the start of the run). */
  since?: Date;
  /** When the run started. Default: `since`, else the oldest JUnit file. */
  startedAt?: Date;
  /** Folder with failure screenshots from `saveFailureArtifacts` (Mobile: `reports/failures`). */
  failuresDir?: string;
  interrupted?: boolean;
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
}

const MODULE_PLATFORMS: Record<ReportModule, string> = {
  web: 'Web',
  api: 'API',
  mobile: 'Mobile',
  database: 'Database · PostgreSQL',
  other: 'Tests',
};

/**
 * Builds the dashboard from JUnit XML, for WebdriverIO/Appium (from `onComplete` in
 * wdio.conf.ts), the Node.js test runner or any tool that writes JUnit. Returns undefined when
 * no JUnit file was found.
 */
export function writeJUnitDashboard(options: JUnitDashboardOptions): SavedDashboard | undefined {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const argv = options.argv ?? process.argv;
  const files = findJUnitFiles(resolve(cwd, options.junit), options.since);
  if (!files.length) return undefined;
  const tests: ReportTest[] = [];
  let device: string | undefined;
  for (const file of files) {
    const parsed = testsFromJUnit(readFileSync(file, 'utf8'), cwd);
    device ??= parsed.info.device;
    tests.push(...parsed.tests);
  }
  if (options.failuresDir && options.screenshots !== 'none') {
    const dir = resolve(cwd, options.failuresDir);
    for (const test of tests) {
      if (test.status === 'failed')
        test.attachments.push(...failureScreenshots(dir, test.title, options.since));
    }
  }
  const oldest = Math.min(...files.map((file) => statSync(file).mtimeMs));
  const total = tests.reduce((sum, test) => sum + test.durationMs, 0);
  const startedAt = options.startedAt ?? options.since ?? new Date(oldest - total);
  const module = options.module ?? 'other';
  return saveDashboard(
    tests.map((test, index) => ({ ...test, id: `t${index}` })),
    {
      startedAt,
      finishedAt: new Date(),
      interrupted: options.interrupted ?? false,
      module,
      executionType: executionType({
        explicit: options.executionType ?? env.QAFUNDIX_RUN_TYPE,
        filters: optionValues(argv, ['--mochaOpts.grep', '--grep', '--test-name-pattern', '-g']),
        files: optionValues(argv, ['--spec']),
        total: tests.length,
      }),
      platform: MODULE_PLATFORMS[module],
      device: device ?? `Node.js ${process.version}`,
      reporterNames: [],
    },
    { options: { ...options, cwd }, env },
  );
}
