import { describe, expect, it } from 'vitest';
import {
  boundaryValues,
  decisionTable,
  equivalenceClasses,
  featureTag,
  requirementTag,
  TAGS,
} from '../../src/index.js';

describe('boundaryValues', () => {
  it('returns the values around both boundaries, in order', () => {
    expect(boundaryValues({ min: 1, max: 100 })).toEqual([
      { value: 0, valid: false, label: 'below min (0)' },
      { value: 1, valid: true, label: 'min (1)' },
      { value: 2, valid: true, label: 'above min (2)' },
      { value: 99, valid: true, label: 'below max (99)' },
      { value: 100, valid: true, label: 'max (100)' },
      { value: 101, valid: false, label: 'above max (101)' },
    ]);
  });

  it('removes duplicates when the range is narrow', () => {
    expect(boundaryValues({ min: 5, max: 6 }).map((c) => c.value)).toEqual([4, 5, 6, 7]);
    expect(boundaryValues({ min: 3, max: 3 }).map((c) => c.value)).toEqual([2, 3, 4]);
  });

  it('supports decimal steps without floating-point noise', () => {
    expect(boundaryValues({ min: 0.1, max: 0.3, step: 0.1 }).map((c) => c.value)).toEqual([
      0, 0.1, 0.2, 0.3, 0.4,
    ]);
  });

  it('rejects impossible ranges and steps', () => {
    expect(() => boundaryValues({ min: 5, max: 1 })).toThrow('min <= max');
    expect(() => boundaryValues({ min: 0, max: Number.NaN })).toThrow(RangeError);
    expect(() => boundaryValues({ min: 0, max: 1, step: 0 })).toThrow('step must be a positive');
  });
});

describe('equivalenceClasses', () => {
  it('returns one case per example, keeping the class name and validity', () => {
    expect(
      equivalenceClasses({
        adult: { valid: true, examples: [30] },
        minor: { valid: false, examples: [10, 17] },
      }),
    ).toEqual([
      { className: 'adult', value: 30, valid: true, label: 'adult: 30' },
      { className: 'minor', value: 10, valid: false, label: 'minor: 10' },
      { className: 'minor', value: 17, valid: false, label: 'minor: 17' },
    ]);
  });

  it('needs at least one example per class', () => {
    expect(() => equivalenceClasses({ empty: { valid: true, examples: [] } })).toThrow(
      'Equivalence class "empty" needs at least one example',
    );
  });
});

describe('decisionTable', () => {
  it('lists every combination with the expected outcome', () => {
    const rules = decisionTable({ member: [true, false], total: [50, 150] }, ({ member, total }) =>
      member || total >= 100 ? 'free shipping' : 'paid shipping',
    );

    expect(rules).toEqual([
      {
        inputs: { member: true, total: 50 },
        expected: 'free shipping',
        label: 'member=true, total=50',
      },
      {
        inputs: { member: true, total: 150 },
        expected: 'free shipping',
        label: 'member=true, total=150',
      },
      {
        inputs: { member: false, total: 50 },
        expected: 'paid shipping',
        label: 'member=false, total=50',
      },
      {
        inputs: { member: false, total: 150 },
        expected: 'free shipping',
        label: 'member=false, total=150',
      },
    ]);
  });

  it('needs at least one value per condition', () => {
    expect(() => decisionTable({ member: [] }, () => 1)).toThrow(
      'Condition "member" needs at least one value',
    );
  });
});

describe('tags', () => {
  it('provides the shared tag convention', () => {
    expect(TAGS).toEqual({ smoke: '@smoke', regression: '@regression', critical: '@critical' });
    expect(Object.isFrozen(TAGS)).toBe(true);
    expect(featureTag('checkout')).toBe('@feature:checkout');
    expect(requirementTag('JIRA-123')).toBe('@req:JIRA-123');
  });

  it('rejects tags that would break --grep', () => {
    expect(() => featureTag('check out')).toThrow('Feature name must start with a letter or digit');
    expect(() => requirementTag('')).toThrow('Requirement id');
    expect(() => requirementTag('-x')).toThrow(TypeError);
  });
});
