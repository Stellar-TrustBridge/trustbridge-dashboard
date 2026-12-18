# Sessions & Org Resolution

This document describes how the dashboard resolves which organizations a maintainer
may act on, and how that list is stored on the session JWT.

## `resolveAvailableOrgs` (`src/lib/auth.ts`)

`resolveAvailableOrgs` builds the org list stored on the JWT at sign-in and token
refresh. It is the single source of truth for org-scoped authorization in the
dashboard.

### Inputs

- The authenticated GitHub user's org memberships (fetched from the GitHub API).
- `ALLOWED_MAINTAINER_ORGS` — the allowlist of orgs permitted to act on Waves.

### Outputs

- An array of org names the user may switch between via `OrgSwitcher` and
  `POST /api/auth/switch-org`.

### Behavior

- **Single org:** a maintainer in one allowed org receives a one-element list.
- **Multiple orgs:** a maintainer in several allowed orgs receives all of them.
- **Orgs outside `ALLOWED_MAINTAINER_ORGS`:** excluded from the returned list.
- **GitHub API failure:** fails closed — returns an empty list rather than a
  stale or over-broad set.
- **Revoked membership:** membership is re-resolved on token refresh, so a
  maintainer removed from an org since the last refresh no longer sees or can
  switch to that org.

### Security notes

A stale or over-broad org list would let a removed maintainer keep acting on
another org's Wave. Resolution therefore fails closed on API errors and is
recomputed on every token refresh.

## Tests

`resolveAvailableOrgs` is covered by automated tests for the happy path (single
and multiple orgs) and failure paths (disallowed orgs excluded, GitHub API
failure returning an empty list, and revoked membership after the last token
refresh).
