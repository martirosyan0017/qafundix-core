import { AUTH_STATE_FILE, test as setup } from 'qafundix/web';

/**
 * Logs in once and saves the session, so every test starts logged in (Playwright's recommended
 * pattern). It runs only when USE_AUTH=true in .env.
 *
 * Logging in through the API is much faster than through the login form. This assumes a JSON
 * login endpoint that sets a session cookie: ADAPT IT to your application (check its network
 * tab for the real request), or log in through your login page object instead.
 */
setup('log in', async ({ request, env }) => {
  const response = await request.post(env.require('AUTH_LOGIN_PATH'), {
    data: { email: env.require('AUTH_EMAIL'), password: env.require('AUTH_PASSWORD') },
  });
  if (!response.ok()) throw new Error(`Login failed with status ${response.status()}`);

  // Saves the cookies of this request context; tests load them via storageState.
  await request.storageState({ path: AUTH_STATE_FILE });
});
