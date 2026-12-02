// Installs the packed package into a fresh project, with none of the optional frameworks, and
// checks it the way a user meets it:
// - the published file list (templates included, nothing private)
// - ESM import and CommonJS require() of Core
// - TypeScript types
// - the `qafundix` command
// - module isolation: no module loads another module's framework, and the optional peer
//   dependencies are neither installed nor needed by Core
// Run `npm run build` first. Needs network access to the npm registry for dependencies.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { builtinModules } from 'node:module';

const root = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'qafundix-smoke-'));
// Run everything through `node` directly, without a shell, so paths with spaces work on every OS.
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Run this script with `npm run test:package`.');
const node = (args, cwd) =>
  execFileSync(process.execPath, args, { cwd, stdio: 'pipe', encoding: 'utf8' });
const npm = (args, cwd) => node([npmCli, ...args], cwd);
const check = (condition, message) => {
  if (!condition) throw new Error(message);
};

// Runtime imports each entry point may have, besides Node built-ins and Core's own dependencies.
const CORE_DEPENDENCIES = ['dotenv', 'pino', 'zod'];
const ALLOWED = {
  'index.js': CORE_DEPENDENCIES,
  'web.js': [...CORE_DEPENDENCIES, '@playwright/test'],
  'api.js': [...CORE_DEPENDENCIES, '@playwright/test'],
  'mobile.js': CORE_DEPENDENCIES, // WebdriverIO is used for types only
  'database.js': [...CORE_DEPENDENCIES, 'pg'],
  // The dashboard works for every module and test runner, so it loads no framework at all
  // (Playwright's reporter types are erased at build time).
  'report.js': CORE_DEPENDENCIES,
  'report-playwright.js': CORE_DEPENDENCIES,
  'report-node-test.js': CORE_DEPENDENCIES,
  // The CLI reuses Core and the framework-free parts of the modules (database guard, mobile
  // capability checks) for `qafundix doctor`; it never imports a test framework.
  'cli.js': ['@clack/prompts', ...CORE_DEPENDENCIES],
};

/** Bare package names that a built file imports, following its relative chunk imports. */
function importsOf(dist, file, seen = new Set()) {
  if (seen.has(file)) return new Set();
  seen.add(file);
  const code = readFileSync(join(dist, file), 'utf8');
  const found = new Set();
  for (const [, specifier] of code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    if (specifier.startsWith('./')) {
      for (const name of importsOf(dist, specifier.slice(2), seen)) found.add(name);
    } else if (!specifier.startsWith('node:') && !builtinModules.includes(specifier)) {
      const parts = specifier.split('/');
      found.add(specifier.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]);
    }
  }
  return found;
}

try {
  // 1. What gets published
  const packed = JSON.parse(npm(['pack', '--json', '--pack-destination', work], root))[0];
  const files = packed.files.map((file) => file.path);
  for (const required of [
    'dist/cli.js',
    'dist/index.d.ts',
    'dist/web.d.ts',
    'dist/report.js',
    'dist/report.d.ts',
    'dist/report-playwright.js',
    'dist/report-node-test.js',
    'templates/web/_gitignore',
    'templates/_addons/ai/web/AGENTS.md',
    'templates/_addons/ai/_shared/CLAUDE.md',
    'templates/_addons/ai/_workflows/01-analyze-requirements.md',
    ...['web', 'api', 'mobile', 'database'].map(
      (module) => `templates/_addons/github-actions/${module}/.github/workflows/tests.yml`,
    ),
    'templates/_addons/accessibility/web/tests/accessibility.spec.ts',
    'templates/_addons/visual/web/tests/visual.spec.ts',
    'templates/_addons/contract/api/src/contracts/post.schema.json',
    'templates/mobile/wdio.conf.ts',
    'templates/database/compose.yaml',
    'templates/api/.env.example',
  ])
    check(files.includes(required), `${required} is missing from the package`);
  // .env files may hold secrets; .env.example files are meant to be shipped.
  const unwanted = files.filter(
    (file) =>
      /(^|\/)(\.env(\.(?!example$)[^/]+)?|\.npmrc)$/.test(file) ||
      /(^|\/)node_modules\/|^(src|tests|scripts|coverage)\//.test(file),
  );
  check(unwanted.length === 0, `Unexpected files in the package: ${unwanted.join(', ')}`);
  console.log(`Package contents ok: ${files.length} files, ${(packed.size / 1024).toFixed(0)} kB`);

  // 2. Install with no optional frameworks
  const tarball = join(work, packed.filename);
  const app = join(work, 'consumer app');
  mkdirSync(app);
  writeFileSync(
    join(app, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true, type: 'module' }),
  );
  npm(['install', '--no-audit', '--no-fund', tarball, 'typescript', '@types/node'], app);
  for (const peer of ['@playwright/test', 'playwright', 'webdriverio', 'pg', 'appium'])
    check(
      !existsSync(join(app, 'node_modules', peer)),
      `${peer} was installed although no module needs it here`,
    );
  console.log('Optional frameworks not installed: ok');

  // 3. Static isolation: what each built entry point imports
  const dist = join(app, 'node_modules', 'qafundix', 'dist');
  for (const [entry, allowed] of Object.entries(ALLOWED)) {
    const extra = [...importsOf(dist, entry)].filter((name) => !allowed.includes(name));
    check(extra.length === 0, `dist/${entry} imports ${extra.join(', ')}`);
  }
  console.log('Each entry point imports only its own framework: ok');

  // 4. Runtime: Core and mobile load without any framework; the others name only their own
  writeFileSync(
    join(app, 'esm.mjs'),
    `import { retry, toCamelCase, ERROR_CODES, isFrameworkError, createLogger } from 'qafundix';
import { mobileCapabilities, BaseScreen } from 'qafundix/mobile';
const value = await retry(async () => toCamelCase('smoke test'), { attempts: 1 });
if (value !== 'smokeTest' || ERROR_CODES.RETRY_EXHAUSTED !== 'RETRY_EXHAUSTED' || isFrameworkError(new Error())) process.exit(1);
if (typeof createLogger !== 'function' || typeof mobileCapabilities !== 'function' || typeof BaseScreen !== 'function') process.exit(1);
// The dashboard and its runner adapters load with no test framework installed.
const report = await import('qafundix/report');
const { default: PlaywrightDashboard } = await import('qafundix/report/playwright');
const { default: nodeTestDashboard } = await import('qafundix/report/node-test');
if (typeof report.writeJUnitDashboard !== 'function' || typeof report.renderDashboard !== 'function') process.exit(4);
if (typeof PlaywrightDashboard !== 'function' || typeof nodeTestDashboard !== 'function') process.exit(4);
if (report.createRedactor()('password=x') !== 'password=[REDACTED]') process.exit(4);
for (const [entry, framework] of [['web', '@playwright/test'], ['api', '@playwright/test'], ['database', 'pg']]) {
  // A copy installed in a parent folder (for example ~/node_modules) is found by Node too.
  let foundOutside;
  try { foundOutside = import.meta.resolve(framework); } catch {}
  if (foundOutside) {
    console.log('note: runtime check for qafundix/' + entry + ' skipped, ' + framework + ' found outside the project at ' + foundOutside);
    continue;
  }
  try {
    await import('qafundix/' + entry);
    process.exit(2);
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.includes("'" + framework + "'")) {
      console.error(entry, error.message);
      process.exit(3);
    }
  }
}
console.log('ESM import ok; report loads without frameworks; web, api and database ask only for their own framework');`,
  );
  writeFileSync(
    join(app, 'cjs.cjs'),
    `const core = require('qafundix');
const mobile = require('qafundix/mobile');
if (typeof core.Logger !== 'function' || typeof mobile.mobileCapabilities !== 'function') process.exit(1);
console.log('CommonJS require ok');`,
  );
  writeFileSync(
    join(app, 'types.ts'),
    `import { EnvironmentManager, Logger, retry, type RetryOptions } from 'qafundix';
const env = new EnvironmentManager({ PORT: '8080' });
const port: number = env.getNumber('PORT', 3000);
const options: RetryOptions = { attempts: 2, delayMs: 10 };
new Logger({ level: 'silent' }).info('typed', { port });
void retry(async () => port, options);`,
  );
  writeFileSync(
    join(app, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        noEmit: true,
        types: ['node'],
      },
      files: ['types.ts'],
    }),
  );
  console.log(node(['esm.mjs'], app).trim());
  console.log(node(['cjs.cjs'], app).trim());
  node([join(app, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'], app);
  console.log('TypeScript types ok');

  // 5. The command
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const reported = npm(['exec', '--', 'qafundix', '--version'], app).trim();
  check(reported === version, `qafundix --version printed "${reported}", expected ${version}`);
  check(
    npm(['exec', '--', 'qafundix', '--help'], app).includes('npx qafundix create'),
    'qafundix --help did not print the usage',
  );
  // `doctor` in a folder that is not a QAFundix project: machine checks only, exit code 0.
  check(
    npm(['exec', '--', 'qafundix', 'doctor'], app).includes('QAFundix doctor'),
    'qafundix doctor did not run',
  );
  console.log(`qafundix command ok (${reported})`);
  console.log(`Package smoke test passed for ${packed.filename}`);
} catch (error) {
  console.error(error.stdout ?? '', error.stderr ?? '', error.message);
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
