# Security policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |

Security fixes are released for the latest minor version.

## Reporting a vulnerability

Please **do not** report security problems in public issues, pull requests or discussions.

Report them privately through GitHub:

1. Open the repository's [Security tab](https://github.com/martirosyan0017/qafundix-core/security).
2. Select **Report a vulnerability**.
3. Describe the problem, including:
   - the affected version of `qafundix`,
   - the steps or a minimal code example that reproduce it,
   - what an attacker could achieve, as far as you know.

Do not include real credentials, tokens or personal data in the report. Use made-up values
instead.

You will receive a reply in the private report. Once a fix is available, it is released as a new
version and described in the [changelog](CHANGELOG.md).

## Scope

This policy covers the code in this repository: the `qafundix` package (Core, modules and CLI),
the starter projects it generates, its examples and its workflows. Problems in third-party
dependencies should be reported to those projects; if one affects QAFundix, a private report
here is still welcome.

Examples of relevant issues:

- Secrets written to logs despite matching the documented [redaction rules](docs/logging.md#secret-redaction).
- Secret values in error messages or error metadata (including API responses and database URLs).
- The database guard letting tests run against `NODE_ENV=production` or a non-test database.
- The CLI overwriting or deleting files outside the folder it created.
- Workflows that could expose repository secrets or publish without approval.
