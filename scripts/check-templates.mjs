// Creates starter projects with the real CLI from the packed package, for every module with its
// default add-ons, with all of its add-ons, and (web) with none. Each project is installed the way
// a user would and checked: types, lint, formatting, dependency isolation, AI files that match
// the real package.json, and `qafundix doctor`. With --run it also runs the starter tests that
// need no extra hardware.
//
// Usage: npm run test:templates -- [--run] [--keep] [web] [api] [mobile] [database]
// Run `npm run build` first. Needs network access to the npm registry.
// --run needs: internet (web, api), DATABASE_URL pointing at a PostgreSQL test database (database).
// Mobile tests need an emulator, so for mobile --run only validates the config and Appium drivers.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this script with `npm run test:templates`.');

const args = process.argv.slice(2);
const runTests = args.includes('--run');
const keep = args.includes('--keep');
const requested = args.filter((arg) => !arg.startsWith('--'));
const modules = requested.length ? requested : ['web', 'api', 'mobile', 'database'];

// Every combination that gets created. `null` = the CLI's defaults (ai, github-actions).
const SCENARIOS = {
  web: [
    ['default', null],
    ['all add-ons', 'ai,github-actions,accessibility,visual,test-data'],
    ['no add-ons', ''],
  ],
  api: [
    ['default', null],
    ['all add-ons', 'ai,github-actions,contract,test-data'],
  ],
  mobile: [
    ['default', null],
    ['all add-ons', 'ai,github-actions,test-data'],
  ],
  database: [
    ['default', null],
    ['all add-ons', 'ai,github-actions,test-data'],
  ],
};

// Packages that must never appear in another module's project.
const FORBIDDEN = {
  web: ['webdriverio', 'appium', '@wdio', 'pg'],
  api: ['webdriverio', 'appium', '@wdio', 'pg'],
  mobile: ['@playwright/test', 'playwright', 'playwright-core', 'pg'],
  database: ['@playwright/test', 'playwright', 'playwright-core', 'webdriverio', 'appium', '@wdio'],
};

const work = mkdtempSync(join(tmpdir(), 'qafundix-templates-'));
const results = [];

const exec = (file, args, cwd, env = {}) =>
  execFileSync(file, args, {
    cwd,
    stdio: 'pipe',
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
const npm = (args, cwd, env) => exec(process.execPath, [npmCli, ...args], cwd, env);
const npmRun = (script, cwd, env) => npm(['run', '--silent', script], cwd, env);

function step(label, name, action) {
  const started = Date.now();
  try {
    const output = action();
    results.push({ label, step: name, ok: true, ms: Date.now() - started });
    return output ?? '';
  } catch (error) {
    results.push({ label, step: name, ok: false, ms: Date.now() - started });
    console.error(`\n✖ ${label}: ${name} failed`);
    console.error(String(error.stdout ?? '').slice(-4000), String(error.stderr ?? '').slice(-4000));
    console.error(error.message);
    return undefined;
  }
}

function skip(label, name, reason) {
  console.log(`  skipped ${name}: ${reason}`);
  results.push({ label, step: name, ok: true, skipped: true, ms: 0 });
}

/** Every installed package name in the project, from `npm ls --all --parseable`. */
function installedPackages(dir) {
  let output;
  try {
    output = npm(['ls', '--all', '--parseable'], dir);
  } catch (error) {
    // npm ls exits non-zero on harmless problems such as an extraneous package; the list is still printed.
    output = error.stdout ?? '';
  }
  const names = new Set();
  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(sep);
    const i = parts.lastIndexOf('node_modules');
    if (i < 0 || i === parts.length - 1) continue;
    names.add(parts[i + 1].startsWith('@') ? `${parts[i + 1]}/${parts[i + 2]}` : parts[i + 1]);
  }
  return names;
}

// Advisories that cannot be fixed in a generated project, each with the reason and the only place
// it may appear. Anything else, or this advisory anywhere else, fails the check.
const UPSTREAM_ONLY = [
  {
    advisory: 'GHSA-g3hv-75wg-m249', // minimatch, moderate denial of service in glob patterns
    inside: 'node_modules/appium-uiautomator2-driver/node_modules/',
    reason:
      'bundled inside appium-uiautomator2-driver (bundleDependencies), which npm overrides cannot ' +
      'change; the driver only passes its own fixed patterns. Recorded 2026-11-29; remove when ' +
      'the driver updates its bundled minimatch.',
  },
  {
    advisory: 'GHSA-c859-jr93-m5j4', // minimatch, moderate: escape() output can over- or under-match
    inside: 'node_modules/appium-uiautomator2-driver/node_modules/',
    reason:
      'the same bundled minimatch copy inside appium-uiautomator2-driver; the driver never calls ' +
      'minimatch.escape(). Recorded 2026-12-02; remove when the driver updates its bundled minimatch.',
  },
];

/** Moderate-or-worse advisories in the project, minus the documented upstream-only ones. */
function auditFindings(dir) {
  let report;
  try {
    report = JSON.parse(npm(['audit', '--json'], dir));
  } catch (error) {
    report = JSON.parse(error.stdout || '{}'); // npm audit exits 1 when it finds something
  }
  const findings = [];
  for (const [name, vulnerability] of Object.entries(report.vulnerabilities ?? {})) {
    if (!['moderate', 'high', 'critical'].includes(vulnerability.severity)) continue;
    // Only the package with the advisory itself; "depends on a vulnerable version" entries follow from it.
    for (const via of vulnerability.via.filter((entry) => typeof entry === 'object')) {
      const known = UPSTREAM_ONLY.find(
        (entry) =>
          String(via.url).endsWith(entry.advisory) &&
          vulnerability.nodes.every((node) => node.replace(/\\/g, '/').startsWith(entry.inside)),
      );
      if (known)
        console.log(`  known upstream finding ${known.advisory} in ${name}: ${known.reason}`);
      else findings.push(`${name} (${vulnerability.severity}): ${via.title} ${via.url}`);
    }
  }
  return findings;
}

/** The AI files exist, have no unfilled placeholders, and name only real npm scripts. */
function checkAiFiles(dir, expectAi) {
  const has = (file) => existsSync(join(dir, file));
  if (!expectAi) {
    if (has('AGENTS.md') || has('CLAUDE.md') || has('.qafundix'))
      throw new Error('AI files were created although the ai capability was not selected');
    return 'no AI files, as selected';
  }
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const scripts = Object.keys(pkg.scripts);
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  if (read('CLAUDE.md').trim() !== '@AGENTS.md') throw new Error('CLAUDE.md must import AGENTS.md');
  const docs = [
    'AGENTS.md',
    ...readdirSync(join(dir, '.qafundix'), { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.md'))
      .map((file) => join('.qafundix', file)),
  ];
  for (const file of docs) {
    const text = read(file);
    const placeholder = /\{\{\w+\}\}/.exec(text);
    if (placeholder) throw new Error(`${file} still contains ${placeholder[0]}`);
    // Every referenced QAFundix document exists (`.qafundix/x.md`, or `NN-name.md` workflows).
    for (const [reference] of text.matchAll(/\.qafundix\/[\w./-]+\.md|\b\d\d-[\w-]+\.md/g)) {
      const path = reference.startsWith('.qafundix')
        ? reference
        : join('.qafundix', 'workflows', reference);
      if (!has(path)) throw new Error(`${file} refers to ${reference}, which does not exist`);
    }
    for (const [, script] of text.matchAll(/`npm run ([\w:-]+)`/g))
      if (!scripts.includes(script))
        throw new Error(`${file} mentions "npm run ${script}", which does not exist`);
  }
  const agents = read('AGENTS.md');
  const missing = scripts.filter((script) => !agents.includes(`\`npm run ${script}\``));
  if (missing.length) throw new Error(`AGENTS.md does not document: ${missing.join(', ')}`);
  const metadata = JSON.parse(read('.qafundix/project.json'));
  if (JSON.stringify(Object.keys(metadata.commands)) !== JSON.stringify(scripts))
    throw new Error('.qafundix/project.json commands differ from package.json scripts');
  for (const workflow of metadata.workflows)
    if (!has(workflow) || !agents.includes(workflow))
      throw new Error(`${workflow} missing or unlinked`);
  return `${docs.length} AI documents, ${metadata.workflows.length} workflows, ${scripts.length} commands, all consistent`;
}

try {
  const packed = JSON.parse(npm(['pack', '--json', '--pack-destination', work], root));
  const tarball = join(work, packed[0].filename);
  console.log(`Packed ${packed[0].filename} (${packed[0].entryCount} files)`);

  for (const module of modules) {
    for (const [scenario, capabilities] of SCENARIOS[module]) {
      const label = `${module} (${scenario})`;
      // A space in the path, like many Windows user folders.
      const dir = join(work, `${module} ${scenario.replace(/\W+/g, '-')}`);
      console.log(`\n▶ ${label}`);

      const cliArgs = [
        join(root, 'dist', 'cli.js'),
        'create',
        `qafundix-${module}-check`,
        '--module',
        module,
        '--directory',
        dir,
        '--no-install',
        '--yes',
        ...(capabilities === null ? [] : ['--capabilities', capabilities]),
      ];
      const created = step(label, 'create with the CLI', () =>
        exec(process.execPath, cliArgs, work, {
          QAFUNDIX_PACKAGE_SPEC: `file:${tarball}`,
          CI: 'true',
        }),
      );
      if (created === undefined) continue;
      const selected =
        capabilities === null ? ['ai', 'github-actions'] : capabilities.split(',').filter(Boolean);

      if (
        step(label, 'npm install', () => npm(['install', '--no-audit', '--no-fund'], dir)) ===
        undefined
      )
        continue;

      step(label, 'typecheck', () => npmRun('typecheck', dir));
      step(label, 'lint', () => npmRun('lint', dir));
      step(label, 'format:check', () => npmRun('format:check', dir));
      step(label, 'dependency isolation', () => {
        const installed = installedPackages(dir);
        const leaked = FORBIDDEN[module].filter((name) =>
          [...installed].some((pkg) => pkg === name || pkg.startsWith(`${name}/`)),
        );
        if (leaked.length) throw new Error(`Unrelated packages installed: ${leaked.join(', ')}`);
        console.log(`  ${installed.size} packages installed, none from other modules`);
      });
      step(label, 'npm audit (all dependencies)', () => {
        const remaining = auditFindings(dir);
        if (remaining.length) throw new Error(`Vulnerabilities:\n${remaining.join('\n')}`);
      });
      step(label, 'AI files match the project', () => {
        console.log(`  ${checkAiFiles(dir, selected.includes('ai'))}`);
      });
      const hasCi = existsSync(join(dir, '.github', 'workflows', 'tests.yml'));
      step(label, 'GitHub Actions only when selected', () => {
        if (hasCi !== selected.includes('github-actions'))
          throw new Error(
            `workflow present: ${hasCi}, selected: ${selected.includes('github-actions')}`,
          );
      });

      if (module === 'mobile') {
        step(label, 'config check (no device)', () => {
          const output = npmRun('check:config', dir, { DEVICE_NAME: 'Android Emulator' });
          if (!output.includes('"platformName": "Android"')) throw new Error(output);
        });
        step(label, 'invalid config is reported', () => {
          try {
            npmRun('check:config', dir, { DEVICE_NAME: ' ', APP_PACKAGE: ' ' });
          } catch (error) {
            if (String(error.stderr).includes('DEVICE_NAME is required')) return;
            throw error;
          }
          throw new Error('check:config accepted an empty DEVICE_NAME');
        });
        step(label, 'Appium finds the UiAutomator2 driver', () => {
          const output = npm(
            ['exec', '--', 'appium', 'driver', 'list', '--installed', '--json'],
            dir,
          );
          if (!JSON.parse(output).uiautomator2) throw new Error(output);
        });
        step(label, 'WebdriverIO loads wdio.conf.ts', () => {
          // `wdio config` is interactive; loading the config through tsx proves it compiles and runs.
          const output = exec(
            process.execPath,
            [
              join(dir, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
              '-e',
              "import('./wdio.conf.ts').then(({ config }) => console.log(JSON.stringify(config.capabilities)));",
            ],
            dir,
          );
          if (!output.includes('UiAutomator2')) throw new Error(output);
        });
      }

      if (runTests && module === 'web') {
        const withDeps = process.env.CI && process.platform === 'linux' ? ['--with-deps'] : [];
        const browsers = ['chromium'];
        step(label, 'install Chromium', () =>
          npm(['exec', '--', 'playwright', 'install', ...withDeps, ...browsers], dir),
        );
      }

      // doctor: always runs and reports; a failure is only an error where this machine should pass.
      const doctorOutput = (() => {
        try {
          return { code: 0, text: npm(['run', '--silent', 'doctor'], dir) };
        } catch (error) {
          return { code: error.status, text: String(error.stdout ?? '') };
        }
      })();
      // Web and API need the network, database needs DATABASE_URL: the same as --run needs.
      const mustPass =
        runTests &&
        (module === 'web' ||
          module === 'api' ||
          (module === 'database' && !!process.env.DATABASE_URL));
      step(label, `qafundix doctor (${mustPass ? 'must pass' : 'reports only'})`, () => {
        if (!doctorOutput.text.includes('QAFundix doctor')) throw new Error('doctor did not run');
        if (mustPass && doctorOutput.code !== 0) throw new Error(doctorOutput.text);
        const summary = doctorOutput.text.trim().split(/\r?\n/).pop();
        console.log(`  doctor: ${summary}`);
      });

      if (runTests && module !== 'mobile') {
        if (module === 'database' && !process.env.DATABASE_URL) {
          skip(label, 'starter tests', 'DATABASE_URL is not set');
        } else {
          if (selected.includes('visual')) {
            // First run writes the baselines (as Playwright documents), the real run compares.
            step(label, 'create visual baselines', () => npmRun('test:visual:update', dir));
          }
          for (const script of ['test:smoke', 'test']) {
            const output = step(label, `npm run ${script}`, () => npm(['run', script], dir));
            if (output)
              console.log(
                output
                  .split(/\r?\n/)
                  .filter(Boolean)
                  .slice(-4)
                  .map((l) => `    ${l}`)
                  .join('\n'),
              );
          }
          step(label, 'QAFundix dashboard written', () => {
            const latest = join(dir, 'reports', 'qafundix', 'latest');
            const report = JSON.parse(readFileSync(join(latest, 'results.json'), 'utf8'));
            const history = JSON.parse(
              readFileSync(join(dir, 'reports', 'qafundix', 'history.json'), 'utf8'),
            );
            const html = readFileSync(join(latest, 'index.html'), 'utf8');
            if (report.run.module !== module) throw new Error(`module is ${report.run.module}`);
            if (!report.stats.total || report.stats.total !== report.tests.length)
              throw new Error('the dashboard has no tests');
            if (report.run.executionType !== 'Full') throw new Error('the last run is not "Full"');
            if (history.length < 2 || history[1].executionType !== 'Smoke')
              throw new Error('history does not hold the smoke run and the full run');
            if (!html.includes('QAFundix Ecosystem') || !html.includes('rel="icon"'))
              throw new Error('the page is missing the QAFundix branding');
            console.log(
              `  dashboard: ${report.stats.passed}/${report.stats.total} passed, ${history.length} runs`,
            );
          });
        }
      }
      if (existsSync(join(dir, 'package.json'))) {
        const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
        console.log(`  devDependencies: ${Object.keys(pkg.devDependencies ?? {}).join(', ')}`);
      }
    }
  }
} finally {
  console.log('\nSummary');
  for (const result of results) {
    const mark = result.skipped ? '-' : result.ok ? '✔' : '✖';
    console.log(
      `  ${mark} ${result.label.padEnd(24)} ${result.step}${result.skipped ? ' (skipped)' : ''}  ${(result.ms / 1000).toFixed(1)}s`,
    );
  }
  const failed = results.filter((result) => !result.ok).length;
  console.log(`\n${results.length} checks, ${failed} failed`);
  if (failed || results.length === 0) process.exitCode = 1;
  if (keep) console.log(`\nProjects kept in ${work}`);
  else {
    // Removing the temporary projects is housekeeping, not a check: on Windows a browser or
    // Appium process can hold a file for a moment after the run, so retry and only warn.
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    } catch (error) {
      console.warn(`\nCould not remove the temporary projects in ${work}: ${error.message}`);
    }
  }
}
