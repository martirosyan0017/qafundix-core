# Examples: good and bad

## A test

```ts
// Good: behaviour in the title, page object for locators, web-first assertion, tags.
test(
  'a user can add a product to the cart',
  { tag: ['@smoke', '@regression', '@feature:cart'] },
  async ({ productPage, cartPage }) => {
    await productPage.open();
    await productPage.addToCart();

    await cartPage.open();
    await expect(cartPage.items).toHaveCount(1);
  },
);
```

```ts
// Bad: raw selectors in the test, a fixed sleep, no tag, an assertion that can never fail.
test('cart', async ({ page }) => {
  await page.goto('/product/1');
  await page.click('div > div:nth-child(3) > button');
  await page.waitForTimeout(3000);
  expect(await page.locator('.cart-item').count()).toBeGreaterThanOrEqual(0);
});
```

## A page object

```ts
// Good: locators from the accessibility tree, actions named like user steps, no assertions.
export class LoginPage extends BasePage {
  readonly path = '/login';
  readonly email = this.page.getByLabel('Email');
  readonly password = this.page.getByLabel('Password');
  readonly submit = this.page.getByRole('button', { name: 'Log in' });

  async logIn(email: string, password: string) {
    await this.email.fill(email);
    await this.password.fill(password);
    await this.submit.click();
  }
}
```

The labels above are examples. In your project, read the real labels from the page first
(`npx playwright codegen <url>`).
