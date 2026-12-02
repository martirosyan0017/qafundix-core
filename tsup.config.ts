import { defineConfig } from 'tsup';

const modules = {
  index: 'src/index.ts',
  web: 'src/modules/web/index.ts',
  api: 'src/modules/api/index.ts',
  mobile: 'src/modules/mobile/index.ts',
  database: 'src/modules/database/index.ts',
  report: 'src/report/index.ts',
  // Runner adapters load by name (Playwright `reporter`, `node --test-reporter`), so each needs
  // its own file with a default export.
  'report-playwright': 'src/report/playwright.ts',
  'report-node-test': 'src/report/node-test.ts',
};

export default defineConfig({
  // One file per public entry point. Code they share (Core) goes into shared chunks, so every
  // module uses the same FrameworkError class and a module never loads another module's code.
  entry: { ...modules, cli: 'src/cli/index.ts' },
  format: ['esm'],
  target: 'node22',
  tsconfig: 'tsconfig.build.json',
  dts: { entry: modules },
  sourcemap: true,
  clean: true,
  splitting: true,
});
