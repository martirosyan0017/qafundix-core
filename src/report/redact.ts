import { DEFAULT_REDACT_KEYS } from '../core/logger/logger.js';

export const REDACTED = '[REDACTED]';

/** Key words whose values are hidden wherever they appear (matched inside longer keys too). */
const LONG_KEYS = [
  ...DEFAULT_REDACT_KEYS,
  'pincode',
  'pin_code',
  'pin-code',
  'passcode',
  'cvv',
  'cvc',
  'otp_code',
  'otpcode',
  'one_time',
  'onetime',
  'card_number',
  'cardnumber',
  'card-number',
  'cardno',
  'security_code',
  'securitycode',
  'access_key',
  'accesskey',
  'client_secret',
  'iban',
  'account_number',
  'accountnumber',
];
/** Short key words: only as a whole word or a `_`/`-`/`.` part of a key, so `spinner` is safe. */
const SHORT_KEYS = ['pin', 'otp', 'pan', 'ssn', 'pwd', 'tan'];

export interface RedactOptions {
  /** More key words to hide, e.g. `['iban', 'national_id']`. */
  keys?: readonly string[];
  /** More patterns to hide completely. */
  patterns?: readonly RegExp[];
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function keyPattern(extra: readonly string[]): string {
  const long = [...LONG_KEYS, ...extra].map(escape).join('|');
  const short = SHORT_KEYS.join('|');
  return `[\\w.-]*(?:${long})[\\w.-]*|(?:[a-z0-9]+[_.-])*(?:${short})(?:[_.-][a-z0-9]+)*`;
}

/** Luhn check, so order numbers and timestamps are not mistaken for card numbers. */
function isCardNumber(digits: string): boolean {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export type Redactor = (text: string) => string;

/**
 * Hides secrets in free text (error messages, stack traces, logs, titles):
 * values of password/token/PIN/CVV/OTP/card keys (`key=value`, `key: value`, `"key": "value"`),
 * `Bearer`/`Basic` credentials, JWTs, passwords in URLs, well-known API key formats, typed
 * values next to sensitive locators (`getByLabel('Password').fill('…')`) and card numbers
 * (only the last four digits stay).
 */
export function createRedactor(options: RedactOptions = {}): Redactor {
  const keys = keyPattern(options.keys ?? []);
  const keyValue = new RegExp(
    `(^|[^\\w.-])(["']?)(${keys})\\2(\\s*[:=]\\s*)(?:"[^"\\n]*"|'[^'\\n]*'|[^\\s"',;&)}\\]]+)`,
    'gi',
  );
  const typedValue = new RegExp(
    `((?:${keys})[^\\n]*?\\.(?:fill|type|pressSequentially|setValue|addValue)\\(\\s*)(["'\`])(?:(?!\\2)[^\\n])*\\2`,
    'gi',
  );
  const patterns = options.patterns ?? [];

  return (text) => {
    let result = text
      .replace(/\b(Bearer|Basic|Token)\s+[\w.~+/=-]{6,}/g, `$1 ${REDACTED}`)
      .replace(/\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/g, REDACTED)
      .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi, `$1${REDACTED}@`)
      .replace(
        /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{10,}/g,
        REDACTED,
      )
      .replace(typedValue, `$1$2${REDACTED}$2`)
      .replace(
        keyValue,
        (_match, before: string, quote: string, key: string, separator: string) => {
          return `${before}${quote}${key}${quote}${separator}${REDACTED}`;
        },
      )
      .replace(/\b\d(?:[ -]?\d){12,18}\b/g, (match) => {
        const digits = match.replace(/\D/g, '');
        return isCardNumber(digits) ? `[CARD •••• ${digits.slice(-4)}]` : match;
      });
    for (const pattern of patterns) {
      const global = pattern.flags.includes('g')
        ? pattern
        : new RegExp(pattern.source, `${pattern.flags}g`);
      result = result.replace(global, REDACTED);
    }
    return result;
  };
}

/** Removes terminal colour codes that Playwright, Mocha and Node.js put in error messages. */
export function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
}
