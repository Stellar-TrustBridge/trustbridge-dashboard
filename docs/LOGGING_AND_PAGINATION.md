# Logging and Pagination

This document describes logging conventions and cursor-based pagination for the
TrustBridge Dashboard API.

## Cursor pagination

Endpoints that return large collections use opaque cursor pagination:

- `GET /api/contributors/paginated`

### Query parameters

| Parameter | Type    | Default | Description                                              |
| --------- | ------- | ------- | -------------------------------------------------------- |
| `limit`   | integer | `25`    | Items per page. Values outside `1..100` fall back to `25`. |
| `cursor`  | string  | —       | Opaque cursor from the previous page's `nextCursor`.     |

### Response shape

```json
{
  "contributors": [],
  "total": 0,
  "hasMore": false,
  "nextCursor": "...",
  "registryMode": "..."
}
```

### Invalid cursors

Invalid or expired cursors never silently restart at page 0. They return HTTP
`400` with the stable contract:

```json
{ "error": "...", "code": "INVALID_CURSOR" }
```

## Export endpoints

- `GET /api/contributors/export/csv` — streams contributors as CSV.
- `GET /api/contributors/export/json` — returns contributors as a JSON array.
- `POST /api/contributors/export/cron` — triggers the scheduled export job.

All export endpoints require a maintainer session or an API key with the
`contributors:export` scope. Session-authenticated `POST` requests must include
the `x-csrf-token` header (see `docs/CSRF.md`).

## Logging

- Log structured JSON with a stable `event` field.
- Never log secrets, tokens, or unmasked sensitive addresses.
- Include request correlation IDs where available.
