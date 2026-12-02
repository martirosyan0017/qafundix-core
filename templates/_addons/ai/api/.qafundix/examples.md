# Examples: good and bad

## A client

```ts
// Good: paths, schemas and expected status in one place; writes never retried.
export class OrdersClient {
  constructor(private readonly api: ApiClient) {}

  async get(id: number) {
    return (await this.api.get(`/orders/${id}`, { schema: orderSchema, retries: 2 })).body;
  }

  async create(order: NewOrder) {
    return this.api.post('/orders', { json: order, schema: orderSchema, expectStatus: 201 });
  }
}
```

## A test

```ts
// Good: one behaviour, explicit expectation from the requirement, cleans up what it created.
test(
  'a new order starts as pending',
  { tag: ['@regression', '@feature:orders', '@req:SHOP-12'] },
  async ({ orders }) => {
    const { body: order } = await orders.create(newOrder());
    created.push(order.id);

    expect(order.status).toBe('pending');
  },
);
```

```ts
// Bad: hand-built URL, no schema, status silenced, expectation copied from the current response.
test('order', async ({ request }) => {
  const res = await request.post('https://api.example.com/orders', { data: { qty: 1 } });
  const body = await res.json();
  expect(body.status).toBe(body.status);
});
```

Endpoints and fields above are examples. In your project, take them from the API specification.
