# Examples: good and bad

```ts
// Good: inside rollbackAfter, parameters, seed + assertion helpers, a tag in the title.
test('paid orders are counted separately @regression', async () => {
  await db.rollbackAfter(async (session) => {
    const [customer] = await seed(session, 'customers', [
      { email: 'qa-1@example.test', name: 'QA' },
    ]);
    await seed(session, 'orders', [
      { customer_id: customer.id, status: 'paid', total_cents: 1000 },
      { customer_id: customer.id, status: 'open', total_cents: 500 },
    ]);

    await expectRowCount(session, 'orders', 1, { where: 'status = $1', params: ['paid'] });
  });
});
```

```ts
// Bad: commits test data, builds SQL from strings, deletes data it did not create.
test('orders', async () => {
  await db.query(`INSERT INTO orders (status) VALUES ('${status}')`);
  await db.query('DELETE FROM orders');
});
```

Table and column names above are examples. In your project, read them from the migrations or
`information_schema` first.
