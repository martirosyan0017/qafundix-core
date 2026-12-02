import type { Browser } from 'webdriverio';
import { ERROR_CODES, FrameworkError, waitFor } from '../../core/index.js';

/**
 * Thin helpers over Appium and WebdriverIO commands that otherwise need platform-specific
 * arguments. Everything else (tap, longPress, scrollIntoView, getContexts, …) is used directly
 * from WebdriverIO.
 */

/** Opens a deep link (`myapp://orders/42`) in the app under test. */
export async function openDeepLink(driver: Browser, url: string, appId: string): Promise<void> {
  await driver.execute('mobile: deepLink', {
    url,
    ...(driver.isIOS ? { bundleId: appId } : { package: appId }),
  });
}

/** Closes and reopens the app, for example to test that data survives a restart. */
export async function restartApp(driver: Browser, appId: string): Promise<void> {
  await driver.terminateApp(appId);
  await driver.activateApp(appId);
}

export interface WebViewOptions {
  /** Pick the WebView whose page URL or title matches. Without both, the first WebView is used. */
  url?: string | RegExp;
  title?: string | RegExp;
  /** How long to wait for a WebView to appear. Defaults to 15 seconds. */
  timeoutMs?: number;
}

/**
 * Switches to a WebView in a hybrid app, waiting until one exists. Afterwards, normal web
 * selectors (`$('button=Pay')`, CSS) work until `switchToNative` is called.
 */
export async function switchToWebView(
  driver: Browser,
  options: WebViewOptions = {},
): Promise<void> {
  const { url, title, timeoutMs = 15_000 } = options;
  try {
    await waitFor(
      async () => {
        const contexts = (await driver.getContexts()) as unknown[];
        return contexts.some((context) => contextName(context).startsWith('WEBVIEW'));
      },
      { timeoutMs, intervalMs: 500, message: 'No WebView appeared' },
    );
  } catch (error) {
    throw new FrameworkError(`No WebView appeared within ${timeoutMs} ms`, {
      code: ERROR_CODES.MOBILE_CONTEXT_NOT_FOUND,
      metadata: { timeoutMs },
      cause: error,
    });
  }
  if (url !== undefined || title !== undefined) {
    await driver.switchContext({ ...(url ? { url } : {}), ...(title ? { title } : {}) } as {
      url: string | RegExp;
    });
    return;
  }
  const contexts = (await driver.getContexts()) as unknown[];
  const webview = contexts.map(contextName).find((name) => name.startsWith('WEBVIEW'));
  await driver.switchContext(webview as string);
}

/** Switches back to the native part of the app. */
export async function switchToNative(driver: Browser): Promise<void> {
  await driver.switchContext('NATIVE_APP');
}

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export interface SwipeOptions {
  /** Share of the screen to swipe across, 0.1–0.9. Defaults to 0.6. */
  distance?: number;
  /** Duration of the movement in milliseconds. Defaults to 400. */
  durationMs?: number;
}

/**
 * Swipes across the middle of the screen with a W3C touch action. `up` moves the content up
 * (like scrolling down a list). For scrolling to a known element, prefer
 * WebdriverIO's `$(selector).scrollIntoView()`.
 */
export async function swipe(
  driver: Browser,
  direction: SwipeDirection,
  options: SwipeOptions = {},
): Promise<void> {
  const { distance = 0.6, durationMs = 400 } = options;
  if (!(distance >= 0.1 && distance <= 0.9))
    throw new RangeError(`distance must be between 0.1 and 0.9, received ${distance}`);
  const { width, height } = await driver.getWindowSize();
  const centerX = Math.round(width / 2);
  const centerY = Math.round(height / 2);
  const half = (size: number) => Math.round((size * distance) / 2);
  type Point = { x: number; y: number };
  const paths: Record<SwipeDirection, [Point, Point]> = {
    up: [
      { x: centerX, y: centerY + half(height) },
      { x: centerX, y: centerY - half(height) },
    ],
    down: [
      { x: centerX, y: centerY - half(height) },
      { x: centerX, y: centerY + half(height) },
    ],
    left: [
      { x: centerX + half(width), y: centerY },
      { x: centerX - half(width), y: centerY },
    ],
    right: [
      { x: centerX - half(width), y: centerY },
      { x: centerX + half(width), y: centerY },
    ],
  };
  const [from, to] = paths[direction];

  await driver
    .action('pointer', { parameters: { pointerType: 'touch' } })
    .move({ x: from.x, y: from.y })
    .down()
    .pause(100)
    .move({ x: to.x, y: to.y, duration: durationMs })
    .up()
    .perform();
}

// Appium returns plain names; with `returnDetailedContexts` it returns objects with an `id`.
function contextName(context: unknown): string {
  if (typeof context === 'string') return context;
  const id = (context as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : '';
}
