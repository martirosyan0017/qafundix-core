import { Writable } from 'node:stream';
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EnvironmentManager, isFrameworkError, Logger } from '../../src/index.js';
import { apiKeyAuth, basicAuth, bearerAuth } from '../../src/modules/api/auth.js';
import { ApiClient } from '../../src/modules/api/client.js';
import { defineApiConfig } from '../../src/modules/api/config.js';

interface FakeAnswer {
  status: number;
  body?: string;
  type?: string;
}

/** A stand-in for Playwright's APIRequestContext that records requests. */
function fakeRequest(...answers: (FakeAnswer | Error)[]) {
  const calls: { path: string; options: Record<string, unknown> }[] = [];
  const request = {
    fetch: async (path: string, options: Record<string, unknown>) => {
      calls.push({ path, options });
      const answer = answers[Math.min(calls.length - 1, answers.length - 1)];
      if (answer instanceof Error) throw answer;
      const { status, body = '', type = 'application/json' } = answer as FakeAnswer;
      return {
        status: () => status,
        ok: () => status >= 200 && status < 300,
        headers: () => ({ 'content-type': type }),
        text: async () => body,
      } as unknown as APIResponse;
    },
  } as unknown as APIRequestContext;
  return { request, calls };
}

async function rejection(
  promise: Promise<unknown>,
): Promise<Error & { code?: string; metadata?: unknown }> {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code?: string };
  }
  throw new Error('expected a rejection');
}

const userSchema = z.object({ id: z.number(), name: z.string() });

describe('ApiClient', () => {
  it('parses JSON, returns status and headers and sends merged headers', async () => {
    const { request, calls } = fakeRequest({ status: 200, body: '{"id":1,"name":"Ada"}' });
    const api = new ApiClient(request, {
      headers: { 'X-Client': 'qa', 'X-Override': 'base' },
      auth: bearerAuth('t0ken'),
    });

    const result = await api.get('/users/1', {
      headers: { 'X-Override': 'request' },
      query: { expand: true },
    });

    expect(result).toMatchObject({ status: 200, ok: true, body: { id: 1, name: 'Ada' } });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(calls[0]).toEqual({
      path: '/users/1',
      options: {
        method: 'GET',
        headers: { 'X-Client': 'qa', 'X-Override': 'request', Authorization: 'Bearer t0ken' },
        params: { expand: true },
      },
    });
  });

  it('sends JSON and form bodies and a timeout', async () => {
    const { request, calls } = fakeRequest({ status: 201, body: '' });
    const api = new ApiClient(request);

    const created = await api.post('/items', { json: { a: 1 }, timeoutMs: 500 });
    await api.put('/items/1', { form: { a: 'b' } });
    await api.patch('/items/1');
    await api.delete('/items/1');

    expect(created.body).toBeUndefined();
    expect(calls.map((call) => call.options.method)).toEqual(['POST', 'PUT', 'PATCH', 'DELETE']);
    expect(calls[0]?.options).toMatchObject({ data: { a: 1 }, timeout: 500 });
    expect(calls[1]?.options).toMatchObject({ form: { a: 'b' } });
  });

  it('sends multipart uploads', async () => {
    const { request, calls } = fakeRequest({ status: 201, body: '{"id":7}' });
    const file = { name: 'report.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b') };

    await new ApiClient(request).post('/uploads', { multipart: { file, note: 'nightly' } });

    expect(calls[0]?.options).toMatchObject({
      method: 'POST',
      multipart: { file, note: 'nightly' },
    });
  });

  it('returns text for non-JSON responses', async () => {
    const { request } = fakeRequest({ status: 200, body: 'pong', type: 'text/plain' });
    expect((await new ApiClient(request).get('/ping')).body).toBe('pong');
  });

  it('expects 2xx by default and reports the status without the query string', async () => {
    const { request } = fakeRequest({ status: 404, body: '{}' });
    const error = await rejection(
      new ApiClient(request).get('/users/9', { query: { token: 'secret-query' } }),
    );

    expect(isFrameworkError(error, 'API_UNEXPECTED_STATUS')).toBe(true);
    expect(error.message).toBe('GET /users/9 returned 404, expected 2xx');
    expect(JSON.stringify(error.metadata)).not.toContain('secret-query');
  });

  it('accepts expected statuses and "any"', async () => {
    const { request } = fakeRequest({ status: 404, body: '{"error":"not found"}' });
    const api = new ApiClient(request);

    expect((await api.get('/x', { expectStatus: 404 })).status).toBe(404);
    expect((await api.get('/x', { expectStatus: [200, 404] })).body).toEqual({
      error: 'not found',
    });
    expect((await api.get('/x', { expectStatus: 'any' })).ok).toBe(false);
    const error = await rejection(api.get('/x', { expectStatus: [200, 201] }));
    expect(error.message).toContain('expected 200 or 201');
  });

  it('validates the body with a schema and lists problems without values', async () => {
    const { request } = fakeRequest({ status: 200, body: '{"id":"secret-id","name":42}' });
    const error = await rejection(new ApiClient(request).get('/users/1', { schema: userSchema }));

    expect(isFrameworkError(error, 'API_INVALID_RESPONSE')).toBe(true);
    expect(error.message).toContain('id: ');
    expect(error.message).toContain('name: ');
    expect(error.message).not.toContain('secret-id');
    expect(error.metadata).toMatchObject({ method: 'GET', path: '/users/1' });

    const ok = fakeRequest({ status: 200, body: '{"id":1,"name":"Ada","extra":true}' });
    const { body } = await new ApiClient(ok.request).get('/users/1', { schema: userSchema });
    expect(body).toEqual({ id: 1, name: 'Ada' });

    const root = fakeRequest({ status: 200, body: '[]' });
    const rootError = await rejection(
      new ApiClient(root.request).get('/u', { schema: userSchema }),
    );
    expect(rootError.message).toContain('(root)');
  });

  it('retries safe methods on 5xx and network errors', async () => {
    const { request, calls } = fakeRequest(
      new Error('ECONNRESET'),
      { status: 503 },
      { status: 200, body: '{"ok":true}' },
    );

    const { body } = await new ApiClient(request).get('/health', { retries: 2 });

    expect(body).toEqual({ ok: true });
    expect(calls).toHaveLength(3);
  }, 10_000);

  it('reports the last 5xx as a status error after the retries', async () => {
    const { request, calls } = fakeRequest({ status: 502 });
    const error = await rejection(new ApiClient(request).get('/health', { retries: 1 }));

    expect(calls).toHaveLength(2);
    expect(error.message).toBe('GET /health returned 502, expected 2xx');
  }, 10_000);

  it('rethrows the last network error after the retries', async () => {
    const { request } = fakeRequest(new Error('ENOTFOUND api.example'));
    const error = await rejection(new ApiClient(request).get('/health', { retries: 1 }));
    expect(error.message).toBe('ENOTFOUND api.example');
  }, 10_000);

  it('never retries methods that change data', async () => {
    const { request, calls } = fakeRequest({ status: 503 });
    const api = new ApiClient(request);

    await expect(api.post('/orders', { retries: 1 })).rejects.toThrow(
      'retries is only allowed for GET, HEAD and OPTIONS, not POST',
    );
    await expect(api.get('/orders', { retries: -1 })).rejects.toThrow(RangeError);
    expect(calls).toHaveLength(0);
  });

  it('logs method, path, status and duration only', async () => {
    const lines: string[] = [];
    const destination = new Writable({
      write(chunk: Buffer, _e, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const { request } = fakeRequest({ status: 200, body: '{"password":"in-body"}' });
    const api = new ApiClient(request, {
      auth: bearerAuth('header-secret'),
      logger: new Logger({ level: 'debug', destination }),
    });

    await api.get('/login', { query: { key: 'query-secret' } });

    const log = lines.join('');
    expect(log).toContain('"path":"/login"');
    expect(log).toContain('"status":200');
    for (const secret of ['header-secret', 'query-secret', 'in-body'])
      expect(log).not.toContain(secret);
  });
});

describe('auth helpers', () => {
  it('build the expected headers, also from lazy secrets', async () => {
    expect(await bearerAuth(async () => 'abc')()).toEqual({ Authorization: 'Bearer abc' });
    expect(await basicAuth('qa', 'pw')()).toEqual({
      Authorization: `Basic ${Buffer.from('qa:pw').toString('base64')}`,
    });
    expect(await apiKeyAuth('X-API-Key', () => 'k')()).toEqual({ 'X-API-Key': 'k' });
  });
});

describe('defineApiConfig', () => {
  it('reads the base URL and CI settings', () => {
    const config = defineApiConfig(
      { timeout: 5_000, use: { extraHTTPHeaders: { Accept: 'text/plain' } } },
      {
        env: new EnvironmentManager({
          API_BASE_URL: 'https://api.example.test',
          CI: 'true',
          WORKERS: '3',
        }),
      },
    );

    expect(config.use?.baseURL).toBe('https://api.example.test/');
    expect(config.use?.extraHTTPHeaders).toEqual({ Accept: 'text/plain' });
    expect(config).toMatchObject({ retries: 2, workers: 3, forbidOnly: true, timeout: 5_000 });
  });

  it('requires API_BASE_URL unless a default is given', () => {
    expect(() => defineApiConfig({}, { env: new EnvironmentManager({}) })).toThrow('API_BASE_URL');
    const config = defineApiConfig(
      {},
      { env: new EnvironmentManager({}), defaultBaseUrl: 'https://fallback.test' },
    );
    expect(config.use?.baseURL).toBe('https://fallback.test/');
    expect(config.retries).toBe(0);
    expect(config.workers).toBeUndefined();
  });
});
