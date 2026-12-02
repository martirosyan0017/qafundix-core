/** Returns the headers that authenticate a request. Called before every request. */
export type AuthProvider = () => Record<string, string> | Promise<Record<string, string>>;

type Secret = string | (() => string | Promise<string>);

const read = async (secret: Secret): Promise<string> =>
  typeof secret === 'function' ? secret() : secret;

/**
 * `Authorization: Bearer <token>`. Pass a function to fetch or refresh the token lazily,
 * for example from a login endpoint.
 */
export function bearerAuth(token: Secret): AuthProvider {
  return async () => ({ Authorization: `Bearer ${await read(token)}` });
}

/** HTTP Basic authentication. */
export function basicAuth(username: string, password: Secret): AuthProvider {
  return async () => ({
    Authorization: `Basic ${Buffer.from(`${username}:${await read(password)}`).toString('base64')}`,
  });
}

/** An API key sent in a header, for example `apiKeyAuth('X-API-Key', process.env.API_KEY)`. */
export function apiKeyAuth(header: string, key: Secret): AuthProvider {
  return async () => ({ [header]: await read(key) });
}
