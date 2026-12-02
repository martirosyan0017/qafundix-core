import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generateProject } from '../../src/cli/generators/project.js';
import {
  CAPABILITIES,
  capabilitiesFor,
  defaultCapabilities,
  MODULE_IDS,
  type CapabilityId,
  type ModuleId,
} from '../../src/cli/modules.js';
import { run } from '../../src/cli/run.js';

const root = resolve(import.meta.dirname, '../..');
const templatesDir = join(root, 'templates');
const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function make(module: ModuleId, capabilities?: CapabilityId[]) {
  const base = mkdtempSync(join(tmpdir(), 'qafundix-caps-'));
  temp.push(base);
  const dir = join(base, 'project');
  generateProject({
    module,
    projectName: `my-${module}`,
    directory: dir,
    templatesDir,
    qafundixSpec: '^1.0.0',
    qafundixVersion: '1.0.0',
    ...(capabilities ? { capabilities } : {}),
  });
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const read = (file: string) => readFileSync(join(dir, file), 'utf8');
  return { dir, pkg, read, has: (file: string) => existsSync(join(dir, file)) };
}

describe('capability catalogue', () => {
  it('turns on AI support and GitHub Actions by default for every module', () => {
    for (const module of MODULE_IDS)
      expect(defaultCapabilities(module)).toEqual(['ai', 'github-actions']);
  });

  it('offers module-specific add-ons only where they apply', () => {
    expect(capabilitiesFor('web')).toEqual([
      'ai',
      'github-actions',
      'accessibility',
      'visual',
      'test-data',
    ]);
    expect(capabilitiesFor('api')).toEqual(['ai', 'github-actions', 'contract', 'test-data']);
    expect(capabilitiesFor('mobile')).toEqual(['ai', 'github-actions', 'test-data']);
    expect(capabilitiesFor('database')).toEqual(['ai', 'github-actions', 'test-data']);
  });
});

describe('every module and add-on combination', () => {
  const baseScripts = [
    'test',
    'test:smoke',
    'test:regression',
    'test:debug',
    'typecheck',
    'lint',
    'format',
    'format:check',
    'doctor',
  ];

  it.each(MODULE_IDS)('%s: the same core scripts in every project', (module) => {
    const { pkg } = make(module, []);
    for (const script of baseScripts) expect(pkg.scripts[script], script).toBeDefined();
  });

  it.each(MODULE_IDS)(
    '%s: without add-ons there are no AI files, no CI and no extra packages',
    (module) => {
      const project = make(module, []);
      expect(project.has('AGENTS.md')).toBe(false);
      expect(project.has('CLAUDE.md')).toBe(false);
      expect(project.has('.qafundix')).toBe(false);
      expect(project.has('.github')).toBe(false);
      for (const id of capabilitiesFor(module))
        for (const dependency of Object.keys(CAPABILITIES[id].devDependencies ?? {}))
          expect(project.pkg.devDependencies[dependency], dependency).toBeUndefined();
    },
  );

  it.each(MODULE_IDS)(
    '%s: every applicable add-on installs exactly its own packages and files',
    (module) => {
      const all = capabilitiesFor(module);
      const project = make(module, all);
      for (const id of all) {
        for (const [dependency, range] of Object.entries(CAPABILITIES[id].devDependencies ?? {}))
          expect(project.pkg.devDependencies[dependency]).toBe(range);
        for (const script of Object.keys(CAPABILITIES[id].scripts ?? {}))
          expect(project.pkg.scripts[script]).toBeDefined();
      }
      expect(project.has('.github/workflows/tests.yml')).toBe(true);
    },
  );

  it('adds the web add-on test files', () => {
    const project = make('web', ['accessibility', 'visual', 'test-data']);
    expect(project.has('tests/accessibility.spec.ts')).toBe(true);
    expect(project.has('tests/visual.spec.ts')).toBe(true);
    expect(project.has('src/data/users.ts')).toBe(true);
    expect(project.pkg.scripts['test:visual:update']).toBe(
      'playwright test --grep @visual --update-snapshots',
    );
  });

  it('adds the contract files and replaces the API data builder for test data', () => {
    const plain = make('api', []);
    const project = make('api', ['contract', 'test-data']);
    expect(project.has('src/contracts/post.schema.json')).toBe(true);
    expect(project.has('tests/contract.spec.ts')).toBe(true);
    expect(plain.read('src/data/posts.ts')).not.toContain('faker');
    expect(project.read('src/data/posts.ts')).toContain("from '@faker-js/faker'");
  });
});

describe('AI support', () => {
  it.each(MODULE_IDS)('%s: AGENTS.md, CLAUDE.md and .qafundix match the real project', (module) => {
    const project = make(module);

    expect(project.read('CLAUDE.md').trim()).toBe('@AGENTS.md');
    const agents = project.read('AGENTS.md');
    expect(agents).not.toMatch(/\{\{\w+\}\}/);
    expect(agents).toContain(`# AGENTS.md: my-${module}`);
    // Every npm script is documented, and nothing that is not a script.
    for (const script of Object.keys(project.pkg.scripts))
      expect(agents, script).toContain(`\`npm run ${script}\``);
    for (const [, script] of agents.matchAll(/`npm run ([\w:-]+)`/g))
      expect(project.pkg.scripts[script as string], script).toBeDefined();

    const metadata = JSON.parse(project.read('.qafundix/project.json'));
    expect(metadata).toMatchObject({
      name: `my-${module}`,
      module,
      qafundix: '1.0.0',
      capabilities: ['ai', 'github-actions'],
      instructions: 'AGENTS.md',
    });
    expect(Object.keys(metadata.commands)).toEqual(Object.keys(project.pkg.scripts));

    for (const file of [
      'architecture.md',
      'conventions.md',
      'commands.md',
      'troubleshooting.md',
      'examples.md',
    ])
      expect(project.has(`.qafundix/${file}`), file).toBe(true);

    // Workflows: only the module's own, all linked from AGENTS.md, no unfilled placeholders.
    const workflows = readdirSync(join(project.dir, '.qafundix', 'workflows'));
    expect(workflows).toHaveLength(13);
    expect(metadata.workflows).toHaveLength(13);
    for (const file of workflows) {
      expect(agents).toContain(`(.qafundix/workflows/${file})`);
      const text = project.read(`.qafundix/workflows/${file}`);
      expect(text, file).not.toMatch(/\{\{\w+\}\}/);
      expect(text, file).toMatch(/## Validate/);
    }
  });

  it('gives each module only its own creation workflow', () => {
    const names = (module: ModuleId) =>
      readdirSync(join(make(module).dir, '.qafundix', 'workflows'));
    expect(names('web')).toContain('04-create-page-object.md');
    expect(names('web')).not.toContain('05-create-screen-object.md');
    expect(names('mobile')).toContain('05-create-screen-object.md');
    expect(names('api')).toContain('06-create-api-client.md');
    expect(names('database')).toContain('07-create-database-test.md');
    expect(names('database')).not.toContain('04-create-page-object.md');
  });

  it('fills the single-test command into the workflows', () => {
    const project = make('database');
    expect(project.read('.qafundix/workflows/07-create-database-test.md')).toContain(
      'npx tsx --test tests/customers.test.ts',
    );
  });
});

describe('qafundix create --capabilities', () => {
  async function create(argv: string[]) {
    const cwd = mkdtempSync(join(tmpdir(), 'qafundix-caps-cli-'));
    temp.push(cwd);
    const out: string[] = [];
    const code = await run(
      {
        argv,
        cwd,
        isTTY: false,
        env: {},
        write: (text) => void out.push(text),
        writeError: (text) => void out.push(text),
        install: async () => undefined,
        packageRoot: root,
      },
      root,
    );
    return { code, out: out.join('\n'), cwd };
  }

  it('accepts a list, and an empty list for none', async () => {
    const some = await create(['create', 'p', '-m', 'web', '-c', 'ai, accessibility,ai']);
    expect(some.code).toBe(0);
    const pkg = JSON.parse(readFileSync(join(some.cwd, 'p', 'package.json'), 'utf8'));
    expect(pkg.devDependencies['@axe-core/playwright']).toBeDefined();
    expect(existsSync(join(some.cwd, 'p', '.github'))).toBe(false);

    const none = await create(['create', 'p', '-m', 'api', '--capabilities', '']);
    expect(none.code).toBe(0);
    expect(existsSync(join(none.cwd, 'p', 'AGENTS.md'))).toBe(false);
  });

  it('rejects unknown add-ons and add-ons of another module', async () => {
    const unknown = await create(['create', 'p', '-m', 'web', '-c', 'ai,magic']);
    expect(unknown.code).toBe(1);
    expect(unknown.out).toContain('Unknown capability "magic"');

    const wrong = await create(['create', 'p', '-m', 'mobile', '-c', 'contract']);
    expect(wrong.code).toBe(1);
    expect(wrong.out).toContain('contract not available for mobile projects');
  });

  it('refuses unsupported add-ons in the generator too', () => {
    expect(() => make('database', ['visual'])).toThrow(
      'visual is not available for database projects',
    );
  });
});
