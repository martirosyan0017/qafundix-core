/**
 * The tag convention shared by every QAFundix project. Tags go in test titles (Mocha, Node's
 * test runner) or Playwright's `tag` option, and select tests with `--grep`:
 *
 * - `@smoke`: a few fast tests that prove the system works at all. Run on every pull request.
 * - `@regression`: the full suite. Run nightly and before releases.
 * - `@critical`: business-critical paths. Run first; a failure blocks a release.
 * - `@feature:<name>`: groups tests by feature, e.g. `@feature:checkout`.
 * - `@req:<id>`: links a test to a requirement or ticket, e.g. `@req:JIRA-123`.
 */
export const TAGS = Object.freeze({
  smoke: '@smoke',
  regression: '@regression',
  critical: '@critical',
} as const);

const TAG_PART = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function part(kind: string, value: string): string {
  if (!TAG_PART.test(value))
    throw new TypeError(
      `${kind} must start with a letter or digit and use only letters, digits, ".", "_" and "-", received "${value}"`,
    );
  return value;
}

/** `@feature:<name>`, for running one feature: `--grep @feature:checkout`. */
export const featureTag = (name: string): string => `@feature:${part('Feature name', name)}`;

/** `@req:<id>`, linking a test to a requirement or ticket for traceability. */
export const requirementTag = (id: string): string => `@req:${part('Requirement id', id)}`;
