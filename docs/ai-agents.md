# Working with AI coding agents

[← Back to README](../README.md)

Every QAFundix project can be developed with Claude Code, OpenAI Codex, Cursor, GitHub Copilot or
any agent that reads [AGENTS.md](https://agents.md). The files are created by default; leave
`ai` out of `--capabilities` if you do not want them.

## What gets created

```text
my-web-tests/
├── AGENTS.md                 the instructions: rules, where things go, commands, done means
├── CLAUDE.md                 one line, @AGENTS.md, so Claude Code reads the same instructions
└── .qafundix/
    ├── project.json          machine-readable: module, capabilities, commands, workflows
    ├── architecture.md       layers and what each must and must not do
    ├── conventions.md        evidence rules, tags, naming, secrets, what never to do
    ├── commands.md           every npm script, generated from package.json
    ├── examples.md           a good and a bad test / page object / client
    ├── troubleshooting.md    symptoms, causes, fixes
    └── workflows/            step-by-step guides with validation commands
```

| Tool                                              | How it finds the instructions   |
| ------------------------------------------------- | ------------------------------- |
| Claude Code                                       | `CLAUDE.md` imports `AGENTS.md` |
| OpenAI Codex, Cursor, Gemini CLI, Jules, Windsurf | read `AGENTS.md` directly       |
| GitHub Copilot (coding agent)                     | reads `AGENTS.md` directly      |

No provider-specific files are needed. Add your own rules to `AGENTS.md`; tool-specific extras
(Claude Code rules or skills, Copilot instruction files) can live next to it.

## The rules every agent follows

1. **Evidence first.** No invented selectors, endpoints, columns or expected results: they come
   from the running application, the specification, the migrations or the requirement.
2. **Never weaken tests.** No deleted tests or assertions, no skips or `.only`, no loosened
   expectations, no blind timeout increases.
3. **Reuse** the existing page, screen and service objects, fixtures and data builders.
4. **No secrets** in code or logs.
5. **Validate** with the project's real commands (`typecheck`, `lint`, `format:check`, the changed
   test, `test:smoke`) and report what ran.

## Workflows

| Workflow                               | Web | Mobile | API | DB  |
| -------------------------------------- | :-: | :----: | :-: | :-: |
| 01 Analyze requirements into scenarios |  ✔  |   ✔    |  ✔  |  ✔  |
| 02 Positive and negative cases         |  ✔  |   ✔    |  ✔  |  ✔  |
| 03 Boundary and edge cases             |  ✔  |   ✔    |  ✔  |  ✔  |
| 04 Create a page object                |  ✔  |        |     |     |
| 05 Create a screen object              |     |   ✔    |     |     |
| 06 Create an API service client        |     |        |  ✔  |     |
| 07 Create a database validation test   |     |        |     |  ✔  |
| 08 Generate test data                  |  ✔  |   ✔    |  ✔  |  ✔  |
| 09 Review automation code              |  ✔  |   ✔    |  ✔  |  ✔  |
| 10 Find duplicated tests               |  ✔  |   ✔    |  ✔  |  ✔  |
| 11 Analyze a failed run                |  ✔  |   ✔    |  ✔  |  ✔  |
| 12 Debug a flaky test                  |  ✔  |   ✔    |  ✔  |  ✔  |
| 13 Improve coverage                    |  ✔  |   ✔    |  ✔  |  ✔  |
| 14 Refactor automation                 |  ✔  |   ✔    |  ✔  |  ✔  |
| 15 Write documentation                 |  ✔  |   ✔    |  ✔  |  ✔  |
| 16 Prepare a regression suite          |  ✔  |   ✔    |  ✔  |  ✔  |

## Example prompts

- "Follow `.qafundix/workflows/01-analyze-requirements.md` for this story: <paste the story>."
- "Create a page object for /checkout using `04-create-page-object.md`. Read the locators from
  the running page first."
- "The nightly run failed; here is the report. Use `11-analyze-failure.md` and classify each
  failure before changing anything."

## Keeping it accurate

The command tables in `AGENTS.md` and `.qafundix/commands.md` are generated from `package.json`
when the project is created. When you add a script, add it to both tables
(see workflow 15). QAFundix's own CI checks that every command the AI files mention exists.
