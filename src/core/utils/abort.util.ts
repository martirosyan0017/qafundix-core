// Internal helpers shared by retry and waitFor. Not part of the public API.

/** Resolves after `ms`, or rejects with `onAbort()` as soon as `signal` aborts. */
export function wait(ms: number, signal: AbortSignal, onAbort: () => unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(onAbort());
      return;
    }
    const abort = (): void => {
      clearTimeout(timer);
      reject(onAbort());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

/** A promise that rejects with `onAbort()` when `signal` aborts; call `cleanup` when done with it. */
export function whenAborted(
  signal: AbortSignal,
  onAbort: () => unknown,
): { promise: Promise<never>; cleanup: () => void } {
  let abort = (): void => {};
  const promise = new Promise<never>((_, reject) => {
    abort = (): void => reject(onAbort());
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });
  return { promise, cleanup: () => signal.removeEventListener('abort', abort) };
}
