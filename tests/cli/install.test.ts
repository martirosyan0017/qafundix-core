import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { installDependencies } from '../../src/cli/install.js';
import { plainPrompter } from '../../src/cli/prompts/prompter.js';

const temp: string[] = [];
afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// Runs the real `npm install` in a project without dependencies: no network needed.
describe('installDependencies', () => {
  it('runs npm install in the project folder, even with spaces in the path', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'qafundix-install-')), 'my project');
    temp.push(dir);
    const { mkdirSync } = await import('node:fs');
    mkdirSync(dir);
    writeFileSync(join(dir, 'package.json'), '{ "name": "empty", "private": true }');

    await installDependencies(dir, 'npm');

    expect(existsSync(join(dir, 'package-lock.json'))).toBe(true);
  }, 60_000);

  it('rejects with the exit code when install fails', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'qafundix-install-'));
    temp.push(dir);
    writeFileSync(join(dir, 'package.json'), '{ broken json');

    await expect(installDependencies(dir, 'npm')).rejects.toThrow(
      /npm install exited with code \d+/,
    );
  }, 60_000);
});

describe('plainPrompter', () => {
  it('prints plain lines and refuses to ask questions', async () => {
    const lines: string[] = [];
    const prompter = plainPrompter((line) => lines.push(line));

    prompter.intro('hi');
    prompter.info('info');
    prompter.success('done');
    prompter.warn('careful');
    prompter.error('broken');
    prompter.note('step 1', 'Next');
    prompter.outro('bye');

    expect(lines).toEqual([
      'hi',
      'info',
      '✔ done',
      '! careful',
      '✖ broken',
      '\nNext\nstep 1\n',
      'bye',
    ]);
    expect(() => prompter.text({ message: 'name?' })).toThrow('non-interactive');
    expect(() => prompter.select({ message: 'which?', options: [] })).toThrow('non-interactive');
  });
});
