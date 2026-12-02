import { ERROR_CODES } from '../errors/error-codes.js';
import { FrameworkError } from '../errors/framework-error.js';
import { wait, whenAborted } from './abort.util.js';

const TIMEOUT = Symbol('wait-for-timeout');

/** Options for `waitFor`. */
export interface WaitForOptions {
  /** Give up after this many milliseconds. Throws `WAIT_TIMEOUT`. */
  timeoutMs: number;
  /** Pause between checks. Defaults to 250 ms. */
  intervalMs?: number;
  /** Describes what is awaited; used in the timeout message. */
  message?: string;
  /** Cancels the wait. Throws `WAIT_ABORTED`. */
  signal?: AbortSignal;
}

/**
 * Calls `condition` until it returns a truthy value, then returns that value.
 * Use it for state that becomes true later: an order status, an email, a database row.
 *
 * - Returning a falsy value (`false`, `null`, `undefined`, `0`, `''`) means "not yet".
 * - An error thrown by `condition` stops the wait and is rethrown unchanged.
 * - `condition` receives an `AbortSignal` that aborts on timeout or cancellation; pass it to
 *   `fetch` or your client so a slow check does not keep running.
 */
export async function waitFor<T>(
  condition: (signal: AbortSignal) => T | Promise<T>,
  options: WaitForOptions,
): Promise<Exclude<T, false | null | undefined | 0 | ''>> {
  const { timeoutMs, intervalMs = 250, message = 'Condition was not met', signal } = options;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0)
    throw new RangeError(`timeoutMs must be a positive number, received ${String(timeoutMs)}`);
  if (!Number.isFinite(intervalMs) || intervalMs < 0)
    throw new RangeError(
      `intervalMs must be a non-negative number, received ${String(intervalMs)}`,
    );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(TIMEOUT), timeoutMs);
  const runSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  let checks = 0;
  const stop = (): FrameworkError =>
    runSignal.reason === TIMEOUT
      ? new FrameworkError(`${message} within ${timeoutMs} ms`, {
          code: ERROR_CODES.WAIT_TIMEOUT,
          metadata: { timeoutMs, checks },
        })
      : new FrameworkError(`Wait was aborted: ${message}`, {
          code: ERROR_CODES.WAIT_ABORTED,
          metadata: { checks },
          cause: runSignal.reason,
        });

  try {
    for (;;) {
      if (runSignal.aborted) throw stop();
      checks += 1;
      const aborted = whenAborted(runSignal, stop);
      let value: T;
      try {
        value = await Promise.race([Promise.resolve(condition(runSignal)), aborted.promise]);
      } finally {
        aborted.cleanup();
      }
      if (value) return value as Exclude<T, false | null | undefined | 0 | ''>;
      await wait(intervalMs, runSignal, stop);
    }
  } finally {
    clearTimeout(timer);
  }
}
