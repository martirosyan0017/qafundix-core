# Examples: good and bad

## A screen object

```ts
// Good: accessibility ids, one selector per platform where they differ, actions that wait.
export class LoginScreen extends BaseScreen {
  readonly email = '~email-input';
  readonly password = '~password-input';
  readonly submit = this.select({ android: '~login-button', ios: '~Log in' });
  protected readonly readySelector = this.email;

  async logIn(email: string, password: string) {
    await this.type(this.email, email);
    await this.type(this.password, password);
    await this.tap(this.submit);
  }
}
```

## A spec

```ts
// Good: tags in the title, a screen object, an assertion about the outcome.
it('shows the home screen after logging in @smoke @regression', async () => {
  await new LoginScreen(browser).waitUntilOpen();
  await new LoginScreen(browser).logIn(env.require('TEST_USER'), env.require('TEST_PASSWORD'));

  expect(await new HomeScreen(browser).isOpen()).toBe(true);
});
```

```ts
// Bad: absolute XPath, a fixed pause, a hard-coded password, no assertion.
it('login', async () => {
  await $('/hierarchy/android.widget.FrameLayout[1]/…/android.widget.Button[2]').click();
  await browser.pause(5000);
  await $('~password').setValue('Secret123!');
});
```

Selectors above are examples. In your project, read them from Appium Inspector first.
