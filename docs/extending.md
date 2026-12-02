# Extending QAFundix

[← Back to README](../README.md)

A generated project is yours. Change anything in it; QAFundix updates arrive through the
`qafundix` package (`npm update qafundix`), never by rewriting your files.

## Add your own fixtures (Web and API)

```ts
// src/fixtures.ts
import { test as base } from 'qafundix/web';
import { CartPage } from './pages/cart.page.js';

export const test = base.extend<{ cartPage: CartPage; adminToken: string }>({
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  adminToken: async ({ env }, use) => use(env.require('ADMIN_TOKEN')),
});
export { expect } from 'qafundix/web';
```

## Add settings

Add the variable to `.env.example` with a comment, then read it with a typed getter:

```ts
const timeout = env.getNumber('CHECKOUT_TIMEOUT_MS', 10_000, { integer: true, min: 1_000 });
const region = env.oneOf('REGION', ['eu', 'us'], 'eu');
```

For many related settings, validate them together with a Zod schema and
[`ConfigLoader`](configuration.md#validate-objects-with-a-schema).

## Hide more secrets in logs

```ts
import { createLogger } from 'qafundix';

const logger = createLogger('checkout', undefined, { redaction: { keys: ['iban', /^card/i] } });
```

See [Logging](logging.md) for how keys are matched.

## Use your own error codes

```ts
import { FrameworkError, isFrameworkError } from 'qafundix';

throw new FrameworkError('Cart is empty', { code: 'CART_EMPTY', metadata: { userId } });
// later
if (isFrameworkError(error, 'CART_EMPTY')) { … }
```

## Use a module without the CLI

Install `qafundix` and the module's framework yourself:

```bash
npm install qafundix
npm install -D @playwright/test   # for qafundix/web or qafundix/api
npm install -D webdriverio        # for qafundix/mobile
npm install pg                    # for qafundix/database
```

## Share code between projects

Put shared page objects, clients or data builders in your own package and depend on `qafundix`
there as a `peerDependency`, so every project uses one copy of Core.
