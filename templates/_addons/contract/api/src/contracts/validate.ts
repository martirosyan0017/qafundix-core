import { readFileSync } from 'node:fs';
import { Ajv, type ValidateFunction } from 'ajv';

/**
 * Contract checks: the API's own JSON Schema (for example from its OpenAPI document) decides
 * what a valid response is, so the tests fail when the API breaks its published contract.
 * Zod schemas in src/schemas/ stay useful for typing; the JSON Schema is the agreement.
 */
const ajv = new Ajv({ allErrors: true, strict: true });
const cache = new Map<string, ValidateFunction>();

function validatorFor(schemaFile: string): ValidateFunction {
  let validate = cache.get(schemaFile);
  if (!validate) {
    const url = new URL(schemaFile, import.meta.url);
    validate = ajv.compile(JSON.parse(readFileSync(url, 'utf8')) as object);
    cache.set(schemaFile, validate);
  }
  return validate;
}

/** Field paths and rules that `value` breaks; empty when it matches. Values are never included. */
export function contractViolations(schemaFile: string, value: unknown): string[] {
  const validate = validatorFor(schemaFile);
  if (validate(value)) return [];
  return (validate.errors ?? []).map(
    (error) => `${error.instancePath || '(root)'} ${error.message ?? 'is invalid'}`,
  );
}
