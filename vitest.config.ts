import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        // Only re-exports or type declarations: no logic to test.
        'src/index.ts',
        'src/**/index.ts',
        'src/core/types/**',
        // Runs only inside Playwright Test; exercised by the web and api starter projects
        // (npm run test:templates -- --run) instead of unit tests.
        'src/modules/*/fixtures.ts',
        // Needs a real terminal; covered by the CLI tests through the Prompter interface.
        'src/cli/prompts/clack.ts',
      ],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      // Core and the modules are shared by every QAFundix project, so a regression here breaks
      // all of them. The suite is fast and service-free, so near-complete coverage is cheap.
      // Branches get a little more room for defensive checks that are hard to reach on purpose.
      thresholds: { statements: 95, lines: 95, functions: 95, branches: 90 },
    },
  },
});
