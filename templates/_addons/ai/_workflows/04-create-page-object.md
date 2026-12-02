---
modules: [web]
---

# Create a page object

**Use when:** a test needs a page that has no page object yet.

## Evidence first

- Open the real page. Collect locators from it: `npx playwright codegen <BASE_URL><path>` or
  `console.log(await page.locator('main').ariaSnapshot())` in a quick spike.
- Check `src/pages/` and `src/components/` first: the page or one of its parts may exist.

## Steps

1. Create `src/pages/<name>.page.ts`:
   ```ts
   export class CheckoutPage extends BasePage {
     readonly path = '/checkout';
     readonly payButton = this.page.getByRole('button', { name: 'Pay now' });
     override async waitUntilReady() {
       await this.payButton.waitFor();
     }
     async pay() {
       await this.payButton.click();
     }
   }
   ```
2. Locator priority: `getByRole` with name > `getByLabel` > `getByText` > `getByTestId` > CSS.
3. Parts used on several pages (header, cart widget) become components in `src/components/`
   (`extends BaseComponent`, locators scoped to `this.root`).
4. Methods are user actions (`pay`, `search(term)`), never assertions.
5. Register it in `src/fixtures.ts` and use it from a test.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run a test that uses the new page object (adapt the path).

## Never

- Invent a label, role name or test id that you did not see on the page.
- Use `nth()`, XPath or generated CSS classes when a role or label exists.
