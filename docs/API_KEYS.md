# API Keys & Privileged Settings Routes

This document describes the maintainer-only API surface for API keys and related
settings endpoints, and how they are represented in `src/lib/openapi-spec.ts`.

## Authentication & authorization

All routes below require:

- A valid authenticated session (`401` when missing/invalid).
- Maintainer role (`403` when the caller is not a maintainer).
- CSRF protection on all mutating methods (`POST`, `PATCH`, `PUT`, `DELETE`).
- Org-scope enforcement: callers may only act on resources belonging to their
  organization (`403`/`404` on cross-org access).

## Audited side effects

Every mutating call on these routes writes an audit log entry capturing the
actor, organization, target resource, and action. API key secrets are only
returned once at creation time and are never re-exposed by listing or detail
endpoints.

## Routes

### `GET /api/registrations/{id}`

Returns a single registration by id. Maintainer-only. `404` when the
registration does not exist or is outside the caller's org scope.

### `GET /api/registrations/deleted`

Lists soft-deleted registrations for the caller's organization. Maintainer-only.
Supports pagination via `limit` and `cursor` query parameters.

### `GET /api/settings/api-keys`

Lists API keys for the organization. Secrets are redacted; only metadata
(`id`, `name`, `prefix`, `createdAt`, `lastUsedAt`, `revokedAt`) is returned.

### `POST /api/settings/api-keys`

Creates a new API key. The plaintext secret is returned exactly once in the
response body. Audited.

### `GET /api/settings/api-keys/{id}`

Returns metadata for a single API key. Secrets are never returned.

### `DELETE /api/settings/api-keys/{id}`

Revokes an API key. Idempotent: revoking an already-revoked key returns `200`
with the existing revoked record. Audited.

### `GET /api/settings/feature-flags`

Returns the organization's feature flag configuration. Maintainer-only.

### `PATCH /api/settings/feature-flags`

Updates feature flags. Validates flag names and values; malformed input returns
`400` with a stable error code. Audited.

### `GET /api/settings/network`

Returns the organization's network configuration. Sensitive addresses are
redacted according to the redaction policy before being returned.

### `PATCH /api/settings/network`

Updates network configuration. Validates addresses/CIDRs; malformed input
returns `400` with a stable error code. Audited.

## Error responses

All routes return errors in the shape:

```json
{ "error": "<message>", "code": "<stable_reason_code>" }
```

Common codes: `unauthorized`, `forbidden`, `not_found`, `invalid_input`,
`csrf_failed`.

## OpenAPI

These paths are documented in `src/lib/openapi-spec.ts` with maintainer-only
security requirements and audited side effects noted in each operation's
description.
