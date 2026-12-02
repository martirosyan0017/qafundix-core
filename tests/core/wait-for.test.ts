import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES, isFrameworkError, waitFor } from '../../src/index.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('waitFor', () => {
  it('returns the first truthy value and checks once per interval', async () => {
    vi.useFakeTimers();
    let checks = 0;
    const result = waitFor(() => (++checks >= 3 ? { status: 'paid' } : null), {
      timeoutMs: 5_000,
      intervalMs: 100,
    });
    await vi.advanceTimersByTimeAsync(200);
    await expect(result).resolves.toEqual({ status: 'paid' });
    expect(checks).toBe(3);
  });

  it('supports async conditions and returns immediately when already true', async () => {
    await expect(waitFor(async () => 'ready', { timeoutMs: 1_000 })).resolves.toBe('ready');
  });

  it('treats every falsy value as "not yet"', async () => {
    vi.useFakeTimers();
    const values: unknown[] = [false, null, undefined, 0, '', 'done'];
    const result = waitFor(() => values.shift(), { timeoutMs: 1_000, intervalMs: 10 });
    await vi.advanceTimersByTimeAsync(50);
    await expect(result).resolves.toBe('done');
  });

  it('throws WAIT_TIMEOUT with the message and number of checks', async () => {
    vi.useFakeTimers();
    const result = waitFor(() => false, {
      timeoutMs: 1_000,
      intervalMs: 300,
      message: 'Order was not paid',
    });
    const assertion = expect(result).rejects.toMatchObject({
      code: ERROR_CODES.WAIT_TIMEOUT,
      message: 'Order was not paid within 1000 ms',
      metadata: { timeoutMs: 1_000, checks: 4 },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await assertion;
  });

  it('stops a slow check at the timeout and aborts its signal', async () => {
    vi.useFakeTimers();
    let received: AbortSignal | undefined;
    const result = waitFor(
      (signal) => {
        received = signal;
        return new Promise<boolean>(() => {});
      },
      { timeoutMs: 500 },
    );
    const assertion = expect(result).rejects.toMatchObject({ code: ERROR_CODES.WAIT_TIMEOUT });
    await vi.advanceTimersByTimeAsync(500);
    await assertion;
    expect(received?.aborted).toBe(true);
  });

  it('throws WAIT_ABORTED when the caller signal aborts', async () => {
    const controller = new AbortController();
    const result = waitFor(() => false, {
      timeoutMs: 60_000,
      intervalMs: 10_000,
      signal: controller.signal,
    });
    controller.abort('test finished');
    const error = await result.catch((e: unknown) => e);
    expect(isFrameworkError(error, ERROR_CODES.WAIT_ABORTED)).toBe(true);
    expect((error as Error).cause).toBe('test finished');
  });

  it('rethrows errors from the condition unchanged', async () => {
    const failure = new Error('database down');
    await expect(
      waitFor(
        () => {
          throw failure;
        },
        { timeoutMs: 1_000 },
      ),
    ).rejects.toBe(failure);
  });

  it('clears its timer after success', async () => {
    vi.useFakeTimers();
    await waitFor(() => true, { timeoutMs: 1_000 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [{ timeoutMs: 0 }, 'timeoutMs must be a positive number'],
    [{ timeoutMs: Number.NaN }, 'timeoutMs must be a positive number'],
    [{ timeoutMs: 100, intervalMs: -1 }, 'intervalMs must be a non-negative number'],
  ])('rejects invalid options %o', async (options, message) => {
    await expect(waitFor(() => true, options)).rejects.toThrow(message);
  });
});
