/**
 * Small helpers that turn classic test-design techniques into data for data-driven tests.
 * They only build case lists; your test runner runs them:
 *
 * ```ts
 * for (const { value, valid, label } of boundaryValues({ min: 1, max: 100 })) {
 *   test(`post id ${label}`, async ({ api }) => { … });
 * }
 * ```
 */

export interface BoundaryCase {
  value: number;
  /** True when `value` is inside `min`…`max`. */
  valid: boolean;
  /** Readable name for a test title, e.g. `below min (0)` or `max (100)`. */
  label: string;
}

export interface BoundaryOptions {
  min: number;
  max: number;
  /** Distance to the neighbouring values. Defaults to 1 (whole numbers). */
  step?: number;
}

/**
 * Boundary Value Analysis: the values just below, on and just above each boundary
 * (`min-step`, `min`, `min+step`, `max-step`, `max`, `max+step`), without duplicates.
 */
export function boundaryValues({ min, max, step = 1 }: BoundaryOptions): BoundaryCase[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max)
    throw new RangeError(`boundaryValues needs finite min <= max, received ${min} and ${max}`);
  if (!Number.isFinite(step) || step <= 0)
    throw new RangeError(`step must be a positive number, received ${step}`);

  const candidates: [number, string][] = [
    [min - step, 'below min'],
    [min, 'min'],
    [min + step, 'above min'],
    [max - step, 'below max'],
    [max, 'max'],
    [max + step, 'above max'],
  ];
  const seen = new Set<number>();
  const cases: BoundaryCase[] = [];
  for (const [raw, name] of candidates) {
    // Avoid 0.30000000000000004-style values for decimal steps.
    const value = Number(raw.toPrecision(12));
    if (seen.has(value)) continue;
    seen.add(value);
    cases.push({ value, valid: value >= min && value <= max, label: `${name} (${value})` });
  }
  return cases.sort((a, b) => a.value - b.value);
}

export interface EquivalenceClass<T> {
  /** Whether the system should accept values from this class. */
  valid: boolean;
  /** One or more representative values. One per class is usually enough. */
  examples: readonly T[];
}

export interface EquivalenceCase<T> {
  className: string;
  value: T;
  valid: boolean;
  label: string;
}

/**
 * Equivalence Partitioning: name each class of inputs that behaves the same, give one or more
 * representative values, and get one case per value.
 */
export function equivalenceClasses<T>(
  classes: Readonly<Record<string, EquivalenceClass<T>>>,
): EquivalenceCase<T>[] {
  const cases: EquivalenceCase<T>[] = [];
  for (const [className, { valid, examples }] of Object.entries(classes)) {
    if (examples.length === 0)
      throw new RangeError(`Equivalence class "${className}" needs at least one example`);
    for (const value of examples)
      cases.push({ className, value, valid, label: `${className}: ${String(value)}` });
  }
  return cases;
}

export interface DecisionRule<C, R> {
  inputs: C;
  expected: R;
  label: string;
}

type Combination<T extends Record<string, readonly unknown[]>> = { [K in keyof T]: T[K][number] };

/**
 * Decision Table Testing: every combination of the given conditions, with the expected outcome
 * from `decide`. Keep `decide` a direct copy of the business rule, written from the
 * requirements, not from the code under test.
 */
export function decisionTable<T extends Record<string, readonly unknown[]>, R>(
  conditions: T,
  decide: (inputs: Combination<T>) => R,
): DecisionRule<Combination<T>, R>[] {
  const keys = Object.keys(conditions) as (keyof T)[];
  for (const key of keys) {
    if (conditions[key]?.length === 0)
      throw new RangeError(`Condition "${String(key)}" needs at least one value`);
  }
  let combinations: Partial<Combination<T>>[] = [{}];
  for (const key of keys) {
    combinations = combinations.flatMap((partial) =>
      (conditions[key] as readonly unknown[]).map((value) => ({ ...partial, [key]: value })),
    );
  }
  return combinations.map((partial) => {
    const inputs = partial as Combination<T>;
    return {
      inputs,
      expected: decide(inputs),
      label: keys.map((key) => `${String(key)}=${String(inputs[key])}`).join(', '),
    };
  });
}
