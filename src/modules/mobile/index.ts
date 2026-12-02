/**
 * qafundix/mobile: Appium + WebdriverIO helpers for Android and iOS.
 * Needs `webdriverio` installed in your project (the Mobile starter project includes it).
 * This module only uses WebdriverIO's types, so importing it never starts a driver.
 */
export {
  deviceCapabilities,
  mobileCapabilities,
  type DeviceCapabilitiesOptions,
  type MobileCapabilities,
  type MobileCapabilitiesOptions,
  type MobilePlatform,
} from './capabilities.js';
export { BaseScreen, type PlatformSelectors } from './base-screen.js';
export { saveFailureArtifacts, type FailureArtifacts } from './artifacts.js';
export {
  openDeepLink,
  restartApp,
  swipe,
  switchToNative,
  switchToWebView,
  type SwipeDirection,
  type SwipeOptions,
  type WebViewOptions,
} from './actions.js';
