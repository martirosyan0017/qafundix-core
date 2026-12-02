# Troubleshooting

Start with `npm run doctor`: it checks Node.js, `DATABASE_URL`, the safety guard, whether the
server answers, and Docker.

| Symptom                                  | Likely cause                          | Fix                                                                                         |
| ---------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `does not look like a test database`     | The URL points at a non-test database | Use a test database (`*_test`); only allow others with `QAFUNDIX_DB_ALLOW` on purpose       |
| `refuse to run with NODE_ENV=production` | Production settings                   | Use `NODE_ENV=test`. Production is never allowed                                            |
| `ECONNREFUSED 127.0.0.1:5432`            | Database not running                  | `npm run db:up`, or fix host and port                                                       |
| `password authentication failed`         | Wrong user or password                | Check `DATABASE_URL` in `.env`                                                              |
| `relation "x" does not exist`            | Table not created in this database    | Run the migrations against the test database; check the name in `information_schema.tables` |
| Test passes alone, fails with others     | Shared data or a committed write      | Put writes inside `db.rollbackAfter`; use unique values                                     |
| Test hangs at the end                    | Pool still open                       | Each file needs `after(() => db.close())`                                                   |

To see each statement: set `LOG_LEVEL=debug` in `.env` and run the single test file again.
