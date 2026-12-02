import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { z } from 'zod';
import { ERROR_CODES, FrameworkError, retry, type Logger } from '../../core/index.js';
import type { AuthProvider } from './auth.js';

/** A file for a multipart upload. */
export interface MultipartFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

// Only methods that never change data are retried.
const SAFE_METHODS: ReadonlySet<HttpMethod> = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface ApiClientOptions {
  /** Headers sent with every request. */
  headers?: Record<string, string>;
  /** Adds authentication headers to every request. */
  auth?: AuthProvider;
  /** Logs one debug line per request: method, path, status and duration. Never headers or bodies. */
  logger?: Logger;
}

export interface ApiRequestOptions<T = unknown> {
  /** Query string parameters. */
  query?: Record<string, string | number | boolean>;
  headers?: Record<string, string>;
  /** Sent as JSON. */
  json?: unknown;
  /** Sent as `application/x-www-form-urlencoded`. */
  form?: Record<string, string | number | boolean>;
  /**
   * Sent as `multipart/form-data`, for file uploads. A file is
   * `{ name: 'report.pdf', mimeType: 'application/pdf', buffer: await readFile(path) }`.
   */
  multipart?: Record<string, string | number | boolean | MultipartFile>;
  /**
   * Expected status code(s). Defaults to any 2xx. Use `'any'` to check the status yourself,
   * for example in negative tests.
   */
  expectStatus?: number | readonly number[] | 'any';
  /** Zod schema the response body must match. The parsed value becomes `body`. */
  schema?: z.ZodType<T>;
  /** Extra attempts for GET, HEAD and OPTIONS when the server answers 5xx or the network fails. */
  retries?: number;
  /** Request timeout in milliseconds. */
  timeoutMs?: number;
}

export interface ApiResult<T> {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  /** Parsed JSON, text for other content types, or `undefined` for an empty body. */
  body: T;
  durationMs: number;
  /** Playwright's response, for anything not covered above. */
  response: APIResponse;
}

class ServerError extends Error {
  constructor(readonly response: APIResponse) {
    super(`Server answered ${response.status()}`);
  }
}

/** Retries 5xx answers and network errors. After the last attempt the real outcome is returned. */
async function fetchWithRetries(
  fetchOnce: () => Promise<APIResponse>,
  retries: number,
): Promise<APIResponse> {
  try {
    return await retry(
      async () => {
        const response = await fetchOnce();
        if (response.status() >= 500) throw new ServerError(response);
        return response;
      },
      { attempts: retries + 1, delayMs: 500, backoff: 'exponential', maxDelayMs: 5_000 },
    );
  } catch (error) {
    const last = error instanceof FrameworkError ? error.cause : error;
    // A 5xx after the last attempt is still a response: let the status check report it.
    if (last instanceof ServerError) return last.response;
    throw last ?? error;
  }
}

/**
 * A small client for one API. It adds base headers and authentication, checks the status,
 * validates the body against a schema and logs each request without secrets.
 *
 * ```ts
 * const api = new ApiClient(request, { auth: bearerAuth(env.require('API_TOKEN')) });
 * const { body } = await api.get('/users/1', { schema: userSchema });
 * ```
 */
export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly options: ApiClientOptions = {},
  ) {}

  get<T = unknown>(path: string, options?: ApiRequestOptions<T>): Promise<ApiResult<T>> {
    return this.send('GET', path, options);
  }

  post<T = unknown>(path: string, options?: ApiRequestOptions<T>): Promise<ApiResult<T>> {
    return this.send('POST', path, options);
  }

  put<T = unknown>(path: string, options?: ApiRequestOptions<T>): Promise<ApiResult<T>> {
    return this.send('PUT', path, options);
  }

  patch<T = unknown>(path: string, options?: ApiRequestOptions<T>): Promise<ApiResult<T>> {
    return this.send('PATCH', path, options);
  }

  delete<T = unknown>(path: string, options?: ApiRequestOptions<T>): Promise<ApiResult<T>> {
    return this.send('DELETE', path, options);
  }

  async send<T = unknown>(
    method: HttpMethod,
    path: string,
    options: ApiRequestOptions<T> = {},
  ): Promise<ApiResult<T>> {
    const { retries = 0 } = options;
    if (!Number.isInteger(retries) || retries < 0)
      throw new RangeError(`retries must be a non-negative integer, received ${String(retries)}`);
    if (retries > 0 && !SAFE_METHODS.has(method))
      throw new TypeError(`retries is only allowed for GET, HEAD and OPTIONS, not ${method}`);

    const headers = {
      ...this.options.headers,
      ...(await this.options.auth?.()),
      ...options.headers,
    };
    const fetchOnce = () =>
      this.request.fetch(path, {
        method,
        headers,
        ...(options.query ? { params: options.query } : {}),
        ...(options.json === undefined ? {} : { data: options.json }),
        ...(options.form ? { form: options.form } : {}),
        ...(options.multipart ? { multipart: options.multipart } : {}),
        ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
      });
    const started = performance.now();
    const response = retries === 0 ? await fetchOnce() : await fetchWithRetries(fetchOnce, retries);
    const durationMs = Math.round(performance.now() - started);
    const status = response.status();
    // The query string is left out of logs and errors: it may contain tokens.
    this.options.logger?.debug('API request', { method, path, status, durationMs });

    checkStatus(method, path, status, options.expectStatus);
    const raw = await readBody(response);
    const body = options.schema ? parseBody(method, path, raw, options.schema) : (raw as T);
    return { status, ok: response.ok(), headers: response.headers(), body, durationMs, response };
  }
}

function checkStatus(
  method: HttpMethod,
  path: string,
  status: number,
  expected: ApiRequestOptions['expectStatus'],
): void {
  if (expected === 'any') return;
  const allowed = expected === undefined ? undefined : [expected].flat();
  const passed = allowed ? allowed.includes(status) : status >= 200 && status < 300;
  if (passed) return;
  const wanted = allowed ? allowed.join(' or ') : '2xx';
  throw new FrameworkError(`${method} ${path} returned ${status}, expected ${wanted}`, {
    code: ERROR_CODES.API_UNEXPECTED_STATUS,
    metadata: { method, path, status, expected: wanted },
  });
}

async function readBody(response: APIResponse): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  const type = response.headers()['content-type'] ?? '';
  return /[/+]json\b/i.test(type) ? (JSON.parse(text) as unknown) : text;
}

function parseBody<T>(method: HttpMethod, path: string, raw: unknown, schema: z.ZodType<T>): T {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  // Only field paths and rule messages are reported, never the received values.
  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.') || '(root)',
    message: issue.message,
  }));
  throw new FrameworkError(
    `${method} ${path} returned a body that does not match the schema: ${issues
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join('; ')}`,
    { code: ERROR_CODES.API_INVALID_RESPONSE, metadata: { method, path, issues } },
  );
}
