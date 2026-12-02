# Utilities

[← Back to README](../README.md)

Small string and date helpers for test data, assertions and reports.

```ts
import { addMilliseconds, normalizeWhitespace, toCamelCase, toIsoString } from 'qafundix';

toCamelCase('Order Total'); // 'orderTotal'
toCamelCase('user_first-name'); // 'userFirstName'
toCamelCase('XMLHttpRequest'); // 'xmlHttpRequest'
normalizeWhitespace('  Total:\n   $10.00  '); // 'Total: $10.00' (useful for UI text assertions)

const start = new Date('2026-01-01T00:00:00.000Z');
toIsoString(start); // '2026-01-01T00:00:00.000Z'
toIsoString(); // current time in ISO format
toIsoString(addMilliseconds(start, 90_000)); // '2026-01-01T00:01:30.000Z' (input date is not changed)
```

| Function                     | Description                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| `toCamelCase(value)`         | Splits on spaces, `_`, `-`, and case changes, then joins as lower camel case.          |
| `normalizeWhitespace(value)` | Trims and collapses all whitespace, including tabs and line breaks, to single spaces.  |
| `toIsoString(date?)`         | ISO 8601 UTC string for `date`, or for now. Throws `RangeError` for an invalid date.   |
| `addMilliseconds(date, ms)`  | Returns a new `Date`; negative values subtract. Throws `RangeError` for invalid input. |

## Test design

Classic techniques as data for data-driven tests. They only build case lists; your test runner
runs them.

```ts
import { boundaryValues, decisionTable, equivalenceClasses } from 'qafundix';

// Boundary Value Analysis: below/at/above both limits, each marked valid or not.
for (const { value, valid, label } of boundaryValues({ min: 1, max: 100 })) {
  test(`quantity ${label}`, async () => {
    /* expect valid ? accepted : rejected */
  });
}
// → below min (0), min (1), above min (2), below max (99), max (100), above max (101)

// Equivalence Partitioning: one representative per class.
equivalenceClasses({
  adult: { valid: true, examples: [30] },
  minor: { valid: false, examples: [17] },
}); // → [{ className: 'adult', value: 30, valid: true, label: 'adult: 30' }, …]

// Decision tables: every combination, with the outcome from the business rule.
decisionTable({ member: [true, false], total: [50, 150] }, ({ member, total }) =>
  member || total >= 100 ? 'free shipping' : 'paid shipping',
); // → 4 rules with inputs, expected and a label
```

`boundaryValues` takes a `step` for decimals (`{ min: 0.1, max: 0.3, step: 0.1 }`).

## Tags

```ts
import { featureTag, requirementTag, TAGS } from 'qafundix';

TAGS.smoke; // '@smoke'  (also regression, critical)
featureTag('checkout'); // '@feature:checkout'
requirementTag('JIRA-123'); // '@req:JIRA-123'
```

The same tags are used by every module, so `--grep @smoke` and `npm run test:smoke` work the same
everywhere. Names with spaces or other characters that would break `--grep` are rejected.

## Types

Core also exports TypeScript types for your own helpers: `ENVIRONMENTS`, `CoreErrorCode`, `EnvironmentName`, `LogLevel`, `CommonConfig`, `ValidatedCommonConfig`, `RetryOptions`, `RetryAttemptInfo`, `NumberVariableOptions`, `LoggerConstructorOptions`, `RedactionOptions`, and `FrameworkErrorOptions`.

```ts
import type { LogLevel, RetryOptions } from 'qafundix';

const apiRetry: RetryOptions = { attempts: 3, delayMs: 500, backoff: 'exponential' };
const level: LogLevel = 'debug';
```
