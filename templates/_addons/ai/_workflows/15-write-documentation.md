---
modules: [web, mobile, api, database]
---

# Write or update documentation

**Use when:** a change adds a command, setting, folder, page/screen/client or way of working.

## What to update

| Change              | Update                                                              |
| ------------------- | ------------------------------------------------------------------- |
| New setting         | `.env.example` (name, comment, safe example), README settings table |
| New npm script      | README; `.qafundix/commands.md` and `AGENTS.md` command tables      |
| New folder or layer | `AGENTS.md` "Where things go", `.qafundix/architecture.md`          |
| New convention      | `.qafundix/conventions.md`                                          |
| New known problem   | `.qafundix/troubleshooting.md` (symptom, cause, fix)                |

## Steps

1. Read the current text first; change only what is outdated.
2. Every command you document must exist in `package.json`: check before writing it.
3. Short sentences, a code block for each command, no marketing words.
4. Never put a real secret, internal hostname or personal data in documentation.

## Validate

- Run each command you documented once.
- `npm run format:check` passes (generated files are excluded).
