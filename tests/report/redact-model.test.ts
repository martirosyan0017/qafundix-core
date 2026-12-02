import { describe, expect, it } from 'vitest';
import {
  cleanTitle,
  computeStats,
  createRunId,
  executionType,
  featureFromFile,
  featureFromTags,
  formatDuration,
  isBlocked,
  optionValues,
  qaseIdsFrom,
  runStatus,
  tagsInTitle,
} from '../../src/report/model.js';
import { createRedactor, REDACTED, stripAnsi } from '../../src/report/redact.js';
import type { TestStatus } from '../../src/report/types.js';

describe('createRedactor', () => {
  const redact = createRedactor();

  it.each([
    ['password=hunter2', `password=${REDACTED}`],
    ['{"password": "hunter2"}', `{"password": ${REDACTED}}`],
    ["user_pin: '1234'", `user_pin: ${REDACTED}`],
    ['PIN=1234 and otp: 998877', `PIN=${REDACTED} and otp: ${REDACTED}`],
    ['cvv=123 cvc=456 pincode=1111', `cvv=${REDACTED} cvc=${REDACTED} pincode=${REDACTED}`],
    ['x-api-key: abc123', `x-api-key: ${REDACTED}`],
    ['Authorization: Bearer abc.def-ghi_123', `Authorization: ${REDACTED} ${REDACTED}`],
    ['header Bearer abcdefghij', `header Bearer ${REDACTED}`],
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.c2lnbmF0dXJlXzEyMw', REDACTED],
    ['https://bob:s3cret@host.test/path', `https://${REDACTED}@host.test/path`],
    ['key sk_live_abcdefghijklmnop', `key ${REDACTED}`],
    ['token ghp_abcdefghijklmnopqrstuvwxyz123456', `token ${REDACTED}`],
    ['card 4111 1111 1111 1111 used', 'card [CARD •••• 1111] used'],
    ['card 4111-1111-1111-1111', 'card [CARD •••• 1111]'],
    [
      "await page.getByLabel('Password').fill('Sup3r!')",
      `await page.getByLabel('Password').fill('${REDACTED}')`,
    ],
  ])('hides %s', (input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  it.each([
    'spinner: visible',
    'order 1234567890123 shipped',
    'timestamp 1764583819000',
    'pinned=true',
    'Expected: "€42.00"',
  ])('keeps harmless text: %s', (input) => {
    expect(redact(input)).toBe(input);
  });

  it('adds custom keys and patterns', () => {
    const custom = createRedactor({ keys: ['national_id'], patterns: [/EMP-\d+/, /X\d/g] });
    expect(custom('national_id=AB12 EMP-42 X1')).toBe(
      `national_id=${REDACTED} ${REDACTED} ${REDACTED}`,
    );
  });

  it('strips terminal colours', () => {
    expect(stripAnsi('\u001b[31mred\u001b[39m')).toBe('red');
  });
});

describe('report model', () => {
  const tests = (statuses: TestStatus[], flaky = 0) =>
    statuses.map((status, index) => ({ status, flaky: index < flaky }));

  it('counts statuses and the pass rate of tests that should run', () => {
    const stats = computeStats(
      tests(['passed', 'passed', 'failed', 'skipped', 'blocked', 'notRun'], 1),
    );
    expect(stats).toEqual({
      total: 6,
      passed: 2,
      failed: 1,
      blocked: 1,
      skipped: 1,
      notRun: 1,
      flaky: 1,
      passRate: 50,
    });
    expect(computeStats([]).passRate).toBe(0);
  });

  it('passes a run only when nothing failed, was left out or interrupted', () => {
    const ok = computeStats(tests(['passed', 'skipped', 'blocked']));
    expect(runStatus(ok, false)).toBe('passed');
    expect(runStatus(ok, true)).toBe('failed');
    expect(runStatus(computeStats(tests(['passed', 'notRun'])), false)).toBe('failed');
    expect(runStatus(computeStats(tests(['skipped'])), false)).toBe('failed');
  });

  it('reads Qase ids from tags, annotations and titles without inventing any', () => {
    expect(
      qaseIdsFrom({
        title: 'Buy (Qase ID: 7, 8)',
        tags: ['@qase:12', '@QASE-13+14', '@smoke'],
        annotations: [
          { type: 'QaseID', description: '15' },
          { type: 'qase', description: '12' },
          { type: 'issue', description: '99' },
          { type: 'qase' },
        ],
      }),
    ).toEqual(['12', '13', '14', '15', '7', '8']);
    expect(qaseIdsFrom({ title: 'No ids' })).toEqual([]);
  });

  it('cleans titles and reads tags and features', () => {
    expect(tagsInTitle('Buy @smoke @feature:cart')).toEqual(['@smoke', '@feature:cart']);
    expect(cleanTitle('Buy a book @smoke  @qase:1 (Qase ID: 3)')).toBe('Buy a book');
    expect(cleanTitle('@smoke')).toBe('@smoke');
    expect(featureFromTags(['@smoke', '@feature:cart'])).toBe('cart');
    expect(featureFromTags(['@smoke'])).toBeUndefined();
    expect(featureFromFile('tests/checkout/cart.spec.ts')).toBe('checkout');
    expect(featureFromFile('tests\\home.spec.ts')).toBe('home');
    expect(featureFromFile('auth.setup.ts')).toBe('auth');
    expect(featureFromFile('test/specs/login.e2e.js')).toBe('login');
  });

  it('recognises blocked tests', () => {
    expect(isBlocked({ tags: ['@blocked'] })).toBe(true);
    expect(isBlocked({ annotations: [{ type: 'fixme' }] })).toBe(true);
    expect(isBlocked({ reason: 'Blocked by BUG-1' })).toBe(true);
    expect(isBlocked({ reason: 'Not ready', tags: [], annotations: [] })).toBe(false);
    expect(isBlocked({})).toBe(false);
  });

  it('reads option values in both forms', () => {
    expect(optionValues(['--grep', '@smoke', '-g=@x', '--grep'], ['--grep', '-g'])).toEqual([
      '@smoke',
      '@x',
    ]);
  });

  it.each([
    [{ explicit: 'sanity', filters: [], files: [], total: 9 }, 'Sanity'],
    [{ filters: [], files: [], total: 9, rerun: true }, 'Rerun'],
    [{ filters: ['@smoke'], files: [], total: 9 }, 'Smoke'],
    [{ filters: ['@sanity|@x'], files: [], total: 9 }, 'Sanity'],
    [{ filters: ['@regression'], files: [], total: 9 }, 'Regression'],
    [{ filters: ['@feature:cart'], files: [], total: 9 }, 'Feature: cart'],
    [{ filters: [], files: [], total: 1 }, 'Single'],
    [{ filters: [], files: ['cart.spec.ts'], total: 4 }, 'Feature'],
    [{ filters: ['checkout'], files: [], total: 4 }, 'Feature'],
    [{ explicit: '  ', filters: [], files: [], total: 4 }, 'Full'],
  ])('names the run type %#', (input, expected) => {
    expect(executionType(input)).toBe(expected);
  });

  it('makes run ids and readable durations', () => {
    expect(createRunId(new Date(2026, 11, 1, 9, 5, 7), () => 0.5)).toBe('20261201-090507-7fff');
    expect(formatDuration(450)).toBe('450ms');
    expect(formatDuration(8600)).toBe('8.6s');
    expect(formatDuration(795_000)).toBe('13m 15s');
    expect(formatDuration(3_723_000)).toBe('1h 2m 3s');
  });
});
