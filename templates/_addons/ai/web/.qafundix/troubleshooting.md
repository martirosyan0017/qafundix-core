# Troubleshooting

Start with `npm run doctor`: it checks Node.js, the browsers, `.env` and that `BASE_URL` answers.

| Symptom                                           | Likely cause                                         | Fix                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `Executable doesn't exist at …`                   | Browser not downloaded                               | `npx playwright install chromium` (or the browsers in `BROWSERS`)                                   |
| `Host system is missing dependencies`             | Linux libraries missing                              | `npx playwright install --with-deps chromium`                                                       |
| `strict mode violation: … resolved to 2 elements` | Locator matches several elements                     | Make it specific (role + name, or scope to a component); never add `.first()` blindly               |
| `Timeout … waiting for locator`                   | Wrong locator, or the element appears later or never | Open the trace; check the DOM snapshot at that step; fix the locator or wait for the real condition |
| Passes locally, fails on CI                       | Timing, data or viewport differences                 | Compare traces from both runs; check `test-results/`; run with `--repeat-each=5` to reproduce       |
| Flaky (passes on retry)                           | Race condition or shared data                        | Follow `.qafundix/workflows/12-debug-flaky-test.md`                                                 |
| `Error reading storage state`                     | `USE_AUTH=true` but the login setup failed           | Run `npx playwright test --project=setup` and fix `tests/auth.setup.ts`                             |
| `BASE_URL must be an absolute URL`                | Missing `https://`                                   | Set the full URL in `.env`                                                                          |

Read a failure from the HTML report: open the failed test, look at the error, the last step,
the screenshot and the trace (network tab and DOM snapshot) before changing any code.
