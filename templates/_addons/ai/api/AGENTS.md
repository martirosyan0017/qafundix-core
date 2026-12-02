# AGENTS.md: {{projectName}}

{{moduleTitle}} project: Playwright's request API + Zod + TypeScript, built on QAFundix
(`qafundix/api`). Instructions for AI coding agents (Claude Code reads this through
`CLAUDE.md`; Codex, Cursor and GitHub Copilot read it directly).

## Rules

1. **Evidence first.** Never invent endpoints, fields, status codes, auth schemes or expected
   values. Take them from the API specification (OpenAPI), existing clients, or real responses.
   If evidence is missing, stop and ask.
2. **Never weaken tests** to make them pass: no deleting tests or assertions, no `test.skip`,
   `fixme` or `.only`, no `expectStatus: 'any'` to silence a failure, no loosened schemas.
3. **Reuse before adding.** Extend the existing clients, schemas and data builders.
4. **No secrets** in code, logs or commits. Tokens come from `.env` (`API_TOKEN`, …).
5. **Validate** with the commands under "Done means" and report the results honestly.

## Where things go

| What                                                                         | Where                                              |
| ---------------------------------------------------------------------------- | -------------------------------------------------- |
| Service client per resource (paths, schemas, expected status; no assertions) | `src/clients/<resource>.client.ts`                 |
| Response schemas (Zod)                                                       | `src/schemas/<resource>.schema.ts`                 |
| Data builders                                                                | `src/data/`                                        |
| Register clients as fixtures                                                 | `src/fixtures.ts`                                  |
| Tests (import `test`, `expect` from `src/fixtures.ts`)                       | `tests/<feature>.spec.ts`                          |
| Settings                                                                     | `.env` (git-ignored), documented in `.env.example` |

## API rules

- Every request goes through `ApiClient` (the `api` fixture or a client): it checks the status,
  validates the schema and logs without secrets.
- Set `schema` on every call that returns data, and `expectStatus` when it is not 2xx.
- `retries` only for GET/HEAD/OPTIONS. Never retry writes.
- Cover per endpoint: success, validation errors (4xx), auth failures (401/403), not found,
  and boundaries (use `boundaryValues` from `qafundix`).
- Tests that create data delete it in `afterEach`.
- Tags: every test `@regression`; the few fastest critical ones also `@smoke`; group with
  `@feature:<name>`; link with `@req:<id>`.

## Commands

{{commands}}

Run one file: `{{runOneTest}}`. Run one test: add `-g "<title>"`.

## Workflows

Open the matching guide before the task:

{{workflows}}

More: `.qafundix/architecture.md`, `.qafundix/conventions.md`, `.qafundix/examples.md`,
`.qafundix/troubleshooting.md`.

## Done means

1. `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
2. The new or changed tests pass, run on their own and then with `npm run test:smoke`.
3. Your summary lists the commands you ran, their results, and anything you could not verify.
