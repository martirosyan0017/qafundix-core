import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { CliError } from '../errors.js';
import {
  CAPABILITIES,
  capabilitiesFor,
  defaultCapabilities,
  IOS_DRIVER,
  MODULES,
  type CapabilityId,
  type MobilePlatformChoice,
  type ModuleId,
} from '../modules.js';

const RESERVED_NAMES = new Set(['node_modules', 'favicon.ico', 'qafundix']);

/** Returns why `name` cannot be used as an npm project name, or undefined when it can. */
export function validateProjectName(name: string): string | undefined {
  if (!name.trim()) return 'Enter a project name.';
  if (name.length > 214) return 'Use at most 214 characters.';
  if (name !== name.toLowerCase()) return 'Use lowercase letters only.';
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name))
    return 'Start with a letter or digit and use only letters, digits, ".", "_" and "-".';
  if (RESERVED_NAMES.has(name)) return `"${name}" is reserved. Choose another name.`;
  return undefined;
}

/**
 * Returns why `directory` cannot receive a new project, or undefined when it can.
 * Existing files are never overwritten, so only missing or empty folders are accepted.
 */
export function validateDestination(directory: string): string | undefined {
  if (!directory.trim()) return 'Enter a folder.';
  const target = resolve(directory);
  if (!existsSync(target)) return undefined;
  if (!statSync(target).isDirectory()) return `${target} is a file, not a folder.`;
  if (readdirSync(target).length > 0)
    return `${target} already exists and is not empty. Choose another folder; nothing is overwritten.`;
  return undefined;
}

export interface GenerateOptions {
  module: ModuleId;
  projectName: string;
  directory: string;
  templatesDir: string;
  /** Version range written for the `qafundix` dependency, e.g. `^1.0.0` or `file:../qafundix.tgz`. */
  qafundixSpec: string;
  /** Mobile only. Defaults to android. */
  platform?: MobilePlatformChoice;
  /** Defaults to the module's default capabilities (AI support and GitHub Actions). */
  capabilities?: readonly CapabilityId[];
  /** Written to `.qafundix/project.json`. */
  qafundixVersion?: string;
}

interface PackageJson {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

// npm never publishes files named .gitignore, so templates store it as _gitignore.
const RENAMES: Readonly<Record<string, string>> = { _gitignore: '.gitignore' };

/** What each npm script does, for `.qafundix/commands.md` and AGENTS.md. */
const SCRIPT_DESCRIPTIONS: Readonly<Record<string, string>> = {
  test: 'Run every test',
  'test:smoke': 'Run the @smoke tests (fast; every pull request)',
  'test:regression': 'Run the @regression tests (full suite; nightly)',
  'test:headed': 'Run with a visible browser',
  'test:debug': 'Run step by step in the debugger / with verbose logs',
  'test:visual:update': 'Accept the current screenshots as the new visual baselines',
  report: 'Open the last HTML report',
  'check:config': 'Validate the mobile settings in .env without a device',
  drivers: 'List the installed Appium drivers',
  'db:up': 'Start the local PostgreSQL test database (Docker)',
  'db:down': 'Stop the local PostgreSQL test database',
  typecheck: 'Check TypeScript types',
  lint: 'Find code problems with ESLint',
  format: 'Format all files with Prettier',
  'format:check': 'Report files that are not formatted',
  doctor: 'Check this machine and project setup, with fixes',
};

/**
 * Copies a template and the selected add-ons into `directory` and personalises them. If anything
 * fails, a folder this call created is removed again; a folder that existed before is left in place.
 */
export function generateProject(options: GenerateOptions): string {
  const source = join(options.templatesDir, options.module);
  if (!existsSync(join(source, 'package.json')))
    throw new CliError(`The ${options.module} template is missing from this QAFundix install.`);
  const problem = validateDestination(options.directory);
  if (problem) throw new CliError(problem);
  const capabilities = options.capabilities ?? defaultCapabilities(options.module);
  const unsupported = capabilities.filter((id) => !capabilitiesFor(options.module).includes(id));
  if (unsupported.length)
    throw new CliError(
      `${unsupported.join(', ')} ${unsupported.length === 1 ? 'is' : 'are'} not available for ` +
        `${options.module} projects. Available: ${capabilitiesFor(options.module).join(', ')}.`,
    );

  const target = resolve(options.directory);
  const created = !existsSync(target);
  try {
    mkdirSync(target, { recursive: true });
    // Copy entry by entry: the target folder itself may already exist (empty).
    copyInto(source, target, false);
    for (const id of capabilities) {
      // `_shared` holds files every module gets; the module folder can replace any of them.
      for (const layer of ['_shared', options.module]) {
        const folder = join(options.templatesDir, '_addons', id, layer);
        if (existsSync(folder)) copyInto(folder, target, true);
      }
    }
    if (capabilities.includes('ai')) copyWorkflows(options, target);
    for (const [from, to] of Object.entries(RENAMES)) {
      const file = join(target, from);
      if (existsSync(file)) {
        writeFileSync(join(target, to), readFileSync(file));
        rmSync(file);
      }
    }
    const pkg = updatePackageJson(target, options, capabilities);
    if (capabilities.includes('ai')) writeProjectMetadata(target, options, capabilities, pkg);
    fillPlaceholders(target, options, pkg);
    // A ready-to-run .env with the example values. It is git-ignored; secrets go there, not in git.
    const envExample = join(target, '.env.example');
    if (existsSync(envExample) && !existsSync(join(target, '.env')))
      writeFileSync(join(target, '.env'), readFileSync(envExample));
    return target;
  } catch (error) {
    if (created) rmSync(target, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Copies `source` into `target`. The base template never overwrites; an add-on layer may
 * replace a file of the base template (both are new files in a folder this run created).
 */
function copyInto(source: string, target: string, overwrite: boolean): void {
  for (const entry of readdirSync(source)) {
    if (entry === 'node_modules') continue;
    cpSync(join(source, entry), join(target, entry), {
      recursive: true,
      errorOnExist: !overwrite,
      force: overwrite,
    });
  }
}

/** Copies the shared AI workflows whose `modules:` front matter includes this module. */
function copyWorkflows(options: GenerateOptions, target: string): void {
  const folder = join(options.templatesDir, '_addons', 'ai', '_workflows');
  if (!existsSync(folder)) return;
  const destination = join(target, '.qafundix', 'workflows');
  mkdirSync(destination, { recursive: true });
  for (const file of readdirSync(folder)
    .filter((name) => name.endsWith('.md'))
    .sort()) {
    const text = readFileSync(join(folder, file), 'utf8');
    const modules = /^modules:\s*\[([^\]]*)\]/m
      .exec(text)?.[1]
      ?.split(',')
      .map((m) => m.trim());
    if (!modules || modules.includes(options.module)) writeFileSync(join(destination, file), text);
  }
}

function updatePackageJson(
  target: string,
  options: GenerateOptions,
  capabilities: readonly CapabilityId[],
): PackageJson {
  const packagePath = join(target, 'package.json');
  const pkg = JSON.parse(readFileSync(packagePath, 'utf8')) as PackageJson;
  pkg.name = options.projectName;
  pkg.dependencies = { ...pkg.dependencies, qafundix: options.qafundixSpec };
  for (const id of capabilities) {
    const { devDependencies, scripts } = CAPABILITIES[id];
    if (devDependencies) pkg.devDependencies = { ...pkg.devDependencies, ...devDependencies };
    if (scripts) pkg.scripts = { ...pkg.scripts, ...scripts };
  }

  if (options.module === 'mobile') {
    const platform = options.platform ?? 'android';
    if (platform !== 'android') pkg.devDependencies = { ...pkg.devDependencies, ...IOS_DRIVER };
    if (platform === 'ios') {
      delete pkg.devDependencies?.['appium-uiautomator2-driver'];
      const envExample = join(target, '.env.example');
      writeFileSync(
        envExample,
        readFileSync(envExample, 'utf8').replace(/^PLATFORM=Android$/m, 'PLATFORM=iOS'),
      );
    }
  }
  if (pkg.devDependencies) pkg.devDependencies = sortKeys(pkg.devDependencies);
  writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
  return pkg;
}

/** `.qafundix/project.json` and `.qafundix/commands.md`, generated from the final package.json. */
function writeProjectMetadata(
  target: string,
  options: GenerateOptions,
  capabilities: readonly CapabilityId[],
  pkg: PackageJson,
): void {
  const folder = join(target, '.qafundix');
  mkdirSync(folder, { recursive: true });
  const info = MODULES[options.module];
  const metadata = {
    name: options.projectName,
    module: options.module,
    moduleTitle: info.title,
    runner: info.runner,
    qafundix: options.qafundixVersion ?? options.qafundixSpec,
    capabilities: [...capabilities],
    ...(options.module === 'mobile' ? { platform: options.platform ?? 'android' } : {}),
    instructions: 'AGENTS.md',
    tags: ['@smoke', '@regression', '@critical', '@feature:<name>', '@req:<id>'],
    runOneTest: info.runOneTest,
    commands: Object.fromEntries(
      Object.keys(pkg.scripts ?? {}).map((name) => [name, `npm run ${name}`]),
    ),
    workflows: existsSync(join(folder, 'workflows'))
      ? readdirSync(join(folder, 'workflows'))
          .filter((file) => file.endsWith('.md'))
          .sort()
          .map((file) => `.qafundix/workflows/${file}`)
      : [],
  };
  writeFileSync(join(folder, 'project.json'), `${JSON.stringify(metadata, null, 2)}\n`);
  writeFileSync(join(folder, 'commands.md'), `${commandsMarkdown(pkg, info.runOneTest)}`);
}

function commandsTable(pkg: PackageJson): string {
  const rows = Object.keys(pkg.scripts ?? {}).map(
    (name) =>
      `| \`npm run ${name}\` | ${SCRIPT_DESCRIPTIONS[name] ?? `Runs \`${pkg.scripts?.[name]}\``} |`,
  );
  return ['| Command | What it does |', '| --- | --- |', ...rows].join('\n');
}

function commandsMarkdown(pkg: PackageJson, runOneTest: string): string {
  return [
    '# Commands',
    '',
    'Generated by QAFundix from `package.json`. These are the only commands this project has.',
    '',
    commandsTable(pkg),
    '',
    `Run one test file: \`${runOneTest}\``,
    '',
    'Select tests by tag: `@smoke`, `@regression`, `@critical`, `@feature:<name>`, `@req:<id>`.',
    '',
  ].join('\n');
}

/** Replaces `{{…}}` placeholders in the text files that use them. */
function fillPlaceholders(target: string, options: GenerateOptions, pkg: PackageJson): void {
  const info = MODULES[options.module];
  const values: Record<string, string> = {
    projectName: options.projectName,
    moduleTitle: info.title,
    runOneTest: info.runOneTest,
    commands: commandsTable(pkg),
    workflows: workflowList(target),
  };
  const files = ['README.md', 'AGENTS.md', ...listFiles(join(target, '.qafundix'))].map((file) =>
    file.startsWith(target) ? file : join(target, file),
  );
  for (const file of files) {
    if (!existsSync(file) || !file.endsWith('.md')) continue;
    const text = readFileSync(file, 'utf8');
    const filled = text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
    if (filled !== text) writeFileSync(file, filled);
  }
}

/** A Markdown list of the workflows this project received, with their titles. */
function workflowList(target: string): string {
  const folder = join(target, '.qafundix', 'workflows');
  if (!existsSync(folder)) return '';
  return readdirSync(folder)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .map((file) => {
      const title = /^# (.+)$/m.exec(readFileSync(join(folder, file), 'utf8'))?.[1] ?? file;
      return `- [${title}](.qafundix/workflows/${file})`;
    })
    .join('\n');
}

function listFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((entry) => join(folder, entry))
    .filter((path) => statSync(path).isFile());
}

function sortKeys(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}
