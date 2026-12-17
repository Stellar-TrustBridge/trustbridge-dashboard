# Contributing

Thanks for helping improve TrustBridge Dashboard. Please read this guide before opening a pull request.

## Getting started

1. Install dependencies with your package manager of choice.
2. Copy any required environment template and fill in local-only values. Never commit secrets, tokens, or real customer addresses.
3. Run the relevant checks for the paths you touched before opening a PR.

## Pull request expectations

- Keep changes focused and match existing patterns; do not introduce parallel subsystems.
- Reference the issue with `Closes #<issue_number>` in the PR description.
- Include the commands you ran and a short output excerpt.
- UI changes should include screenshots.
- Document any new inputs, outputs, environment variables, reason codes, or ABI surfaces in the README or `docs/`.

## Security scanner exclusions (PolinRider)

The Wave malware gate runs PolinRider via `.github/workflows/polinrider-security.yml` and is configured by `docs/SECURITY_POLINRIDER.md` and the rules under `security/`. Some dashboard fixtures are intentionally excluded from scanning because they contain synthetic payloads used to exercise detection and redaction paths.

### Intentional fixture exclusions

Exclusions are limited to test fixtures under the dashboard test directories that are required to validate scanner behavior. Each exclusion must be listed in `docs/SECURITY_POLINRIDER.md` with:

- the exact path or glob being excluded,
- the reason the fixture must contain scanner-triggering content,
- the owning area/team, and
- a review date or expiry so stale exclusions are revisited.

Do not add broad directory exclusions or exclude production source, configuration, or workflow files.

### Proposing a new exclusion

1. Confirm the fixture cannot be rewritten to avoid the scanner trigger while still testing the intended behavior.
2. Open an issue or PR describing the fixture, why it is needed, and the failure it prevents.
3. Add the exclusion to `docs/SECURITY_POLINRIDER.md` and keep `security/` and `.github/workflows/polinrider-security.yml` consistent with it.
4. Request review from a security maintainer. Exclusions are not merged without explicit security approval.

### Reviewing exclusions

- Reviewers verify the exclusion is narrowly scoped and still necessary.
- Exclusions that are no longer needed, or that have passed their review date, should be removed.
- Any change to scanner exclusions must keep the docs, `security/` rules, and the workflow in sync.

## Reporting security issues

Do not open public issues for vulnerabilities. Follow the process in `docs/SECURITY_POLINRIDER.md` and contact the security maintainers privately.
