import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULE_IDS } from '../../src/cli/modules.js';

const templates = resolve(import.meta.dirname, '../../templates');

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  overrides?: Record<string, unknown>;
}

describe('template package.json files', () => {
  it.each(MODULE_IDS)('%s overrides install with every supported npm version', (module) => {
    const manifest = JSON.parse(
      readFileSync(join(templates, module, 'package.json'), 'utf8'),
    ) as Manifest;
    const direct = { ...manifest.dependencies, ...manifest.devDependencies };
    for (const [name, value] of Object.entries(manifest.overrides ?? {})) {
      // npm 10 (bundled with Node.js 22 and 24) cannot resolve "$name" references to
      // devDependencies: `npm install` stops with "Unable to resolve reference".
      expect(JSON.stringify(value), `override ${name}`).not.toContain('"$');
      // npm refuses an override that conflicts with a direct dependency.
      if (name in direct && typeof value === 'string')
        expect(value, `override ${name}`).toBe(direct[name]);
    }
  });
});
