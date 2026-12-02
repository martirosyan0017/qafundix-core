---
modules: [web, mobile, api, database]
---

# Analyze requirements into test scenarios

**Use when:** you get a user story, ticket or specification and need to decide what to test.

## Evidence first

- Read the requirement in full, including acceptance criteria and linked designs or API specs.
- Read the existing tests for the same feature (`grep` for its `@feature:` tag) so you do not
  duplicate them.
- List open questions instead of guessing. Ambiguity is a finding, not something to fill in.

## Steps

1. Restate the feature in one sentence and name its `@feature:<name>` tag.
2. List the rules the requirement states (each "must", "should", "only if").
3. For each rule, write scenarios as `Given / When / Then`, one behaviour each:
   - the main success path,
   - each validation or business rule failure,
   - permissions and states (logged out, other role, empty, already done).
4. Mark risk: `@critical` for money, security, data loss and legal; `@smoke` for the one or two
   fastest checks that prove the feature works at all; everything gets `@regression`.
5. Note what is out of scope and why.

## Output

A table: scenario · rule it covers · tags · test level (UI / API / DB) · open questions.
Prefer the lowest level that can prove the rule (DB or API before UI).

## Validate

- Every rule from step 2 is covered by at least one scenario or listed as out of scope.
- No expected result is your guess: each comes from the requirement or an answered question.
