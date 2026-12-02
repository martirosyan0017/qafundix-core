---
modules: [mobile]
---

# Create a screen object

**Use when:** a spec needs an app screen that has no screen object yet.

## Evidence first

- Open the screen in Appium Inspector (or log `await driver.getPageSource()` once) on **each**
  platform you support. Note accessibility ids first.
- Check `tests/screens/` first: the screen may exist.

## Steps

1. Create `tests/screens/<name>.screen.ts`:
   ```ts
   export class CartScreen extends BaseScreen {
     readonly checkout = this.select({ android: '~checkout-button', ios: '~Checkout' });
     protected readonly readySelector = this.checkout;
     async goToCheckout() {
       await this.tap(this.checkout);
     }
   }
   ```
2. Selector priority: accessibility id (`~id`) > resource-id / name > UiAutomator / class chain.
   No absolute XPath.
3. Use `this.select({ android, ios })` only when the platforms really differ.
4. Actions use `tap`, `type`, `textOf` (they wait). Gestures: QAFundix `swipe`, WebdriverIO
   `longPress` and `scrollIntoView`. WebViews: `switchToWebView` / `switchToNative`.
5. Methods are user actions, never assertions.

## Validate

```bash
npm run typecheck
npm run lint
npm run check:config
{{runOneTest}}
```

The last command needs a running emulator or device; if none is available, say so.

## Never

- Use a selector you did not see in the inspector for that platform.
- Add `browser.pause()`; wait for a condition instead.
