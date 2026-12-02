---
modules: [api]
---

# Create an API service client

**Use when:** tests need a resource (endpoint group) that has no client yet.

## Evidence first

- The API specification (OpenAPI/Swagger) for the resource: paths, methods, request bodies,
  responses, status codes, auth.
- One real response per endpoint (from the docs' examples or a single manual call against the
  test environment).

## Steps

1. Schema in `src/schemas/<resource>.schema.ts` with Zod, copied from the specification.
   Export the types with `z.infer`.
2. Client in `src/clients/<resource>.client.ts`:
   ```ts
   export class OrdersClient {
     constructor(private readonly api: ApiClient) {}
     async get(id: number) {
       return (await this.api.get(`/orders/${id}`, { schema: orderSchema, retries: 2 })).body;
     }
     async create(o: NewOrder) {
       return this.api.post('/orders', { json: o, schema: orderSchema, expectStatus: 201 });
     }
     async getRaw(id: number) {
       return this.api.get(`/orders/${id}`, { expectStatus: 'any' });
     }
   }
   ```
3. `schema` on every call that returns data; `expectStatus` when not 2xx; `retries` only on reads.
4. A `getRaw`-style method (`expectStatus: 'any'`) for negative tests.
5. Data builder in `src/data/` (`newOrder(overrides)`), register the client in `src/fixtures.ts`.

## Validate

```bash
npm run typecheck
npm run lint
{{runOneTest}}
```

Run a test that uses the new client (adapt the path).

## Never

- Invent a path, field or status code that the specification does not show.
- Use `z.any()` or `.passthrough()` to make a mismatch go away.
