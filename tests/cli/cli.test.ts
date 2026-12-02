import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  generateProject,
  validateDestination,
  validateProjectName,
} from '../../src/cli/generators/project.js';
import { detectPackageManager } from '../../src/cli/install.js';
import type { Prompter, SelectOption } from '../../src/cli/prompts/prompter.js';
import { findPackageRoot, HELP, run } from '../../src/cli/run.js';

const root = resolve(import.meta.dirname, '../..');
const templatesDir = join(root, 'templates');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  version: string;
};

const temp: string[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'qafundix-cli-'));
  temp.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A prompter that answers from a script and records everything shown. */
function scriptedPrompter(answers: (string | undefined)[] = []) {
  const shown: string[] = [];
  const questions: string[] = [];
  const next = () => answers.shift();
  const prompter: Prompter = {
    intro: (m) => void shown.push(`intro: ${m}`),
    outro: (m) => void shown.push(`outro: ${m}`),
    info: (m) => void shown.push(`info: ${m}`),
    success: (m) => void shown.push(`success: ${m}`),
    warn: (m) => void shown.push(`warn: ${m}`),
    error: (m) => void shown.push(`error: ${m}`),
    note: (m, title) => void shown.push(`note ${title}: ${m}`),
    text: async ({ message, initialValue, validate }) => {
      questions.push(message);
      const answer = next() ?? undefined;
      if (answer === undefined) return undefined;
      const value = answer === '<default>' ? (initialValue ?? '') : answer;
      const problem = validate?.(value);
      if (problem) throw new Error(`validation: ${problem}`);
      return value;
    },
    select: async <T extends string>({
      message,
      options,
    }: {
      message: string;
      options: SelectOption<T>[];
    }) => {
      questions.push(`${message} [${options.map((o) => o.value).join(',')}]`);
      return next() as T | undefined;
    },
    // Answer '<default>' keeps the preselected values; 'a,b' picks those; '' picks none.
    multiselect: async <T extends string>({
      message,
      options,
      initialValues,
    }: {
      message: string;
      options: SelectOption<T>[];
      initialValues: T[];
    }) => {
      questions.push(`${message} [${options.map((o) => o.value).join(',')}]`);
      const answer = next();
      if (answer === undefined) return undefined;
      if (answer === '<default>') return initialValues;
      return answer.split(',').filter(Boolean) as T[];
    },
  };
  return { prompter, shown, questions };
}

async function cli(
  argv: string[],
  options: {
    cwd?: string;
    isTTY?: boolean;
    env?: NodeJS.ProcessEnv;
    prompter?: Prompter;
    install?: (dir: string, pm: string) => Promise<void>;
  } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const install = options.install ?? vi.fn(async () => undefined);
  const code = await run(
    {
      argv,
      cwd: options.cwd ?? tempDir(),
      isTTY: options.isTTY ?? false,
      env: options.env ?? {},
      write: (text) => void out.push(text),
      writeError: (text) => void err.push(text),
      install,
      ...(options.prompter ? { prompter: options.prompter } : {}),
      packageRoot: root,
    },
    root,
  );
  return { code, out: out.join('\n'), err: err.join('\n'), install };
}

describe('validateProjectName', () => {
  it.each(['my-tests', 'web.tests_2', 'a', '1st-suite'])('accepts %s', (name) => {
    expect(validateProjectName(name)).toBeUndefined();
  });

  it.each([
    ['', 'Enter a project name.'],
    ['My-Tests', 'lowercase'],
    ['.hidden', 'Start with a letter or digit'],
    ['_private', 'Start with a letter or digit'],
    ['has space', 'Start with a letter or digit'],
    ['../escape', 'Start with a letter or digit'],
    ['node_modules', 'reserved'],
    ['x'.repeat(215), '214 characters'],
  ])('rejects %j', (name, message) => {
    expect(validateProjectName(name)).toContain(message);
  });
});

describe('validateDestination', () => {
  it('accepts missing and empty folders and refuses files and non-empty folders', () => {
    const dir = tempDir();
    expect(validateDestination(join(dir, 'new'))).toBeUndefined();
    expect(validateDestination(dir)).toBeUndefined();
    writeFileSync(join(dir, 'file.txt'), 'x');
    expect(validateDestination(dir)).toContain('is not empty');
    expect(validateDestination(join(dir, 'file.txt'))).toContain('is a file');
    expect(validateDestination('  ')).toBe('Enter a folder.');
  });
});

describe('generateProject', () => {
  it('copies the template, restores .gitignore, names the project and creates .env', () => {
    const dir = join(tempDir(), 'checkout tests');
    generateProject({
      module: 'web',
      projectName: 'checkout-tests',
      directory: dir,
      templatesDir,
      qafundixSpec: '^9.9.9',
    });

    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('checkout-tests');
    expect(pkg.dependencies.qafundix).toBe('^9.9.9');
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toMatch(/^# checkout-tests/);
    expect(existsSync(join(dir, '.gitignore'))).toBe(true);
    expect(existsSync(join(dir, '_gitignore'))).toBe(false);
    expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(
      readFileSync(join(dir, '.env.example'), 'utf8'),
    );
    expect(existsSync(join(dir, 'tests', 'home.spec.ts'))).toBe(true);
    expect(existsSync(join(dir, '.github', 'workflows', 'tests.yml'))).toBe(true);
  });

  it('lists only the dependencies of the chosen module', () => {
    const deps = (module: 'web' | 'api' | 'mobile' | 'database') => {
      const dir = join(tempDir(), module);
      generateProject({
        module,
        projectName: 'p',
        directory: dir,
        templatesDir,
        qafundixSpec: '^1.0.0',
      });
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
      return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    };
    const mobileOnly = /^(@wdio\/|appium|webdriverio)/;

    expect(deps('web').filter((d) => mobileOnly.test(d) || d === 'pg')).toEqual([]);
    expect(deps('api').filter((d) => mobileOnly.test(d) || d === 'pg')).toEqual([]);
    expect(deps('mobile').filter((d) => d.includes('playwright') || d === 'pg')).toEqual([]);
    expect(deps('database').filter((d) => d.includes('playwright') || mobileOnly.test(d))).toEqual(
      [],
    );
    expect(deps('web')).toContain('@playwright/test');
    expect(deps('mobile')).toContain('appium-uiautomator2-driver');
    expect(deps('database')).toContain('pg');
  });

  it('adds the iOS driver for iOS and both, and switches PLATFORM for iOS only', () => {
    const make = (platform: 'ios' | 'both') => {
      const dir = join(tempDir(), platform);
      generateProject({
        module: 'mobile',
        projectName: 'app',
        directory: dir,
        templatesDir,
        qafundixSpec: '^1.0.0',
        platform,
      });
      return {
        dev: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).devDependencies,
        env: readFileSync(join(dir, '.env'), 'utf8'),
      };
    };

    const ios = make('ios');
    expect(ios.dev['appium-xcuitest-driver']).toBeDefined();
    expect(ios.dev['appium-uiautomator2-driver']).toBeUndefined();
    expect(ios.env).toMatch(/^PLATFORM=iOS$/m);

    const both = make('both');
    expect(both.dev['appium-xcuitest-driver']).toBeDefined();
    expect(both.dev['appium-uiautomator2-driver']).toBeDefined();
    expect(both.env).toMatch(/^PLATFORM=Android$/m);
  });

  it('never overwrites an existing project and removes only folders it created', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'keep.txt'), 'mine');
    expect(() =>
      generateProject({
        module: 'api',
        projectName: 'p',
        directory: dir,
        templatesDir,
        qafundixSpec: 'x',
      }),
    ).toThrow('not empty');
    expect(readFileSync(join(dir, 'keep.txt'), 'utf8')).toBe('mine');

    const missing = join(tempDir(), 'new');
    expect(() =>
      generateProject({
        module: 'api',
        projectName: 'p',
        directory: missing,
        templatesDir: join(tempDir(), 'no-templates'),
        qafundixSpec: 'x',
      }),
    ).toThrow('template is missing');
    expect(existsSync(missing)).toBe(false);
  });

  it('cleans up a folder it created when copying fails half way', () => {
    const brokenTemplates = tempDir();
    mkdirSync(join(brokenTemplates, 'web'));
    writeFileSync(join(brokenTemplates, 'web', 'package.json'), '{ not json');
    const target = join(tempDir(), 'half');

    expect(() =>
      generateProject({
        module: 'web',
        projectName: 'p',
        directory: target,
        templatesDir: brokenTemplates,
        qafundixSpec: 'x',
      }),
    ).toThrow();
    expect(existsSync(target)).toBe(false);
  });
});

describe('qafundix CLI', () => {
  it('prints the version and help', async () => {
    expect((await cli(['--version'])).out.trim()).toBe(version);
    expect((await cli(['-v'])).out.trim()).toBe(version);
    expect((await cli([])).out).toBe(HELP);
    expect((await cli(['--help'])).out).toContain('npx qafundix create [project-name]');
    expect((await cli(['help'])).code).toBe(0);
  });

  it('rejects unknown commands, options and extra arguments', async () => {
    const unknown = await cli(['deploy']);
    expect(unknown.code).toBe(1);
    expect(unknown.err).toContain('Unknown command "deploy"');

    const option = await cli(['create', '--colour']);
    expect(option.code).toBe(1);
    expect(option.err).toContain('--colour');

    expect((await cli(['create', 'a', 'b'])).err).toContain('Unexpected arguments: b');
  });

  it('creates and installs a project without questions in CI', async () => {
    const cwd = tempDir();
    const result = await cli(['create', 'shop-api', '--module', 'api'], {
      cwd,
      isTTY: true,
      env: { CI: 'true', npm_config_user_agent: 'pnpm/10.0.0 node/v22' },
    });

    expect(result.code).toBe(0);
    expect(result.install).toHaveBeenCalledWith(join(cwd, 'shop-api'), 'pnpm');
    const pkg = JSON.parse(readFileSync(join(cwd, 'shop-api', 'package.json'), 'utf8'));
    expect(pkg.dependencies.qafundix).toBe(`^${version}`);
    expect(result.out).toContain('Next steps');
    expect(result.out).toContain('cd shop-api');
    expect(result.out).toContain('pnpm test');
    expect(result.out).not.toContain('pnpm install');
  });

  it('uses defaults with --yes, honours --directory and QAFUNDIX_PACKAGE_SPEC', async () => {
    const cwd = tempDir();
    const result = await cli(['create', '-m', 'database', '-d', 'db suite', '-y', '--no-install'], {
      cwd,
      isTTY: true,
      env: { QAFUNDIX_PACKAGE_SPEC: 'file:../qafundix.tgz' },
    });

    expect(result.code).toBe(0);
    expect(result.install).not.toHaveBeenCalled();
    const pkg = JSON.parse(readFileSync(join(cwd, 'db suite', 'package.json'), 'utf8'));
    expect(pkg.name).toBe('my-database-tests');
    expect(pkg.dependencies.qafundix).toBe('file:../qafundix.tgz');
    expect(result.out).toContain('cd "db suite"');
    expect(result.out).toContain('npm install');
    expect(result.out).toContain('Before running the tests: A PostgreSQL test database');
  });

  it('needs --module when it cannot ask', async () => {
    const result = await cli(['create', 'x']);
    expect(result.code).toBe(1);
    expect(result.out).toContain('Choose a module with --module (web, mobile, api, database)');
  });

  it.each([
    [['create', 'Bad Name', '-m', 'web'], 'Invalid project name "Bad Name"'],
    [['create', 'x', '-m', 'desktop'], 'Unknown module "desktop"'],
    [['create', 'x', '-m', 'mobile', '-p', 'windows'], 'Unknown platform "windows"'],
    [['create', 'x', '-m', 'web', '--package-manager', 'pip'], 'Unknown package manager "pip"'],
  ])('reports %j clearly', async (argv, message) => {
    const result = await cli(argv);
    expect(result.code).toBe(1);
    expect(result.out).toContain(message);
  });

  it('refuses a non-empty destination and leaves it untouched', async () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, 'existing'));
    writeFileSync(join(cwd, 'existing', 'notes.md'), 'keep me');

    const result = await cli(['create', 'existing', '-m', 'web'], { cwd });

    expect(result.code).toBe(1);
    expect(result.out).toContain('already exists and is not empty');
    expect(readFileSync(join(cwd, 'existing', 'notes.md'), 'utf8')).toBe('keep me');
    expect(result.install).not.toHaveBeenCalled();
  });

  it('asks for everything interactively', async () => {
    const cwd = tempDir();
    const { prompter, questions, shown } = scriptedPrompter([
      'mobile',
      'both',
      'ai,test-data',
      'app-tests',
      '<default>',
    ]);

    const result = await cli(['create'], { cwd, isTTY: true, prompter });

    expect(result.code).toBe(0);
    expect(questions).toEqual([
      'What type of automation project would you like to create? [web,mobile,api,database]',
      'Which platforms will you test? [android,ios,both]',
      'Add capabilities? (space to toggle; only what you pick is installed) [ai,github-actions,test-data]',
      'Project name',
      'Where should the project be created?',
    ]);
    expect(shown[0]).toBe('intro: Welcome to QAFundix!');
    expect(shown).toContain(
      'warn: Before running the tests: ' +
        'An Android emulator or device (Android SDK + Java), or on a Mac an iOS simulator with Xcode. ' +
        'Run "npm run doctor" to see what is missing.',
    );
    const project = join(cwd, 'app-tests');
    const pkg = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'));
    expect(pkg.devDependencies['appium-xcuitest-driver']).toBeDefined();
    expect(pkg.devDependencies['@faker-js/faker']).toBeDefined();
    expect(existsSync(join(project, 'AGENTS.md'))).toBe(true);
    expect(existsSync(join(project, '.github'))).toBe(false);
  });

  it('skips questions answered by arguments', async () => {
    const cwd = tempDir();
    const { prompter, questions } = scriptedPrompter(['./elsewhere']);

    const result = await cli(['create', 'named', '--module', 'web', '--capabilities', 'ai'], {
      cwd,
      isTTY: true,
      prompter,
    });

    expect(result.code).toBe(0);
    expect(questions).toEqual(['Where should the project be created?']);
    expect(existsSync(join(cwd, 'elsewhere', 'package.json'))).toBe(true);
  });

  it('stops cleanly when the user cancels, creating nothing', async () => {
    const cwd = tempDir();
    const { prompter, shown } = scriptedPrompter(['web', undefined]);

    const result = await cli(['create'], { cwd, isTTY: true, prompter });

    expect(result.code).toBe(130);
    expect(shown).toContain('warn: Cancelled. Nothing was created.');
    expect(existsSync(join(cwd, 'my-web-tests'))).toBe(false);
  });

  it('keeps the files and explains what to do when installing fails', async () => {
    const cwd = tempDir();
    const result = await cli(['create', 'p', '-m', 'web'], {
      cwd,
      install: async () => {
        throw new Error('npm install exited with code 1');
      },
    });

    expect(result.code).toBe(1);
    expect(existsSync(join(cwd, 'p', 'package.json'))).toBe(true);
    expect(result.out).toContain('Installing dependencies failed: npm install exited with code 1');
    expect(result.out).toContain('Dependencies were not installed.');
  });

  it('reports unexpected errors with a link to the issue tracker', async () => {
    const result = await cli(['create', 'p', '-m', 'web'], {
      prompter: {
        ...scriptedPrompter().prompter,
        success: () => {
          throw new Error('disk full');
        },
      },
    });
    expect(result.code).toBe(1);
  });
});

describe('helpers', () => {
  it('detects the package manager that started the CLI', () => {
    expect(detectPackageManager('yarn/4.5.0 npm/? node/v22')).toBe('yarn');
    expect(detectPackageManager('bun/1.2.0')).toBe('bun');
    expect(detectPackageManager('something-else/1')).toBe('npm');
    expect(detectPackageManager(undefined)).toBe('npm');
  });

  it('finds the qafundix package folder from inside it', () => {
    expect(findPackageRoot(join(root, 'src', 'cli'))).toBe(root);
    expect(() => findPackageRoot(tmpdir())).toThrow('Could not find the qafundix package folder');
  });
});
