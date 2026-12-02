# Troubleshooting

Start with `npm run doctor`: it checks Node.js, `.env` and that `API_BASE_URL` answers.

| Symptom                                             | Likely cause                                       | Fix                                                                              |
| --------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `API_UNEXPECTED_STATUS: GET /x returned 401`        | Missing or expired token                           | Check `API_TOKEN` in `.env` (or the CI secret)                                   |
| `API_UNEXPECTED_STATUS: … returned 404`             | Wrong path or base URL, or the data does not exist | Compare with the API specification; check `API_BASE_URL`                         |
| `API_INVALID_RESPONSE: … does not match the schema` | The API changed, or the schema is wrong            | The message lists each field; check the specification before changing the schema |
| `getaddrinfo ENOTFOUND`                             | Wrong host, VPN or proxy                           | Check the URL; `npm run doctor`                                                  |
| `retries is only allowed for GET, HEAD and OPTIONS` | Retrying a write                                   | Do not retry writes; make the test robust instead                                |
| Passes alone, fails in the full run                 | Tests share or depend on data                      | Give each test its own data; clean up in `afterEach`                             |

To see each request: set `LOG_LEVEL=debug` in `.env` and run the single test again.
