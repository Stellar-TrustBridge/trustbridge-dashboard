# Sessions

## Session info

`GET /api/auth/session-info` returns the authenticated user, the active organization, and the CSRF token for the current session. Clients must send the returned CSRF token in the `x-csrf-token` header on state-changing requests.

## Switching organizations

`POST /api/auth/switch-org` switches the active organization for the current session. It requires a valid session cookie and a matching `x-csrf-token` header. Requests without a valid CSRF token are rejected with `403`.

## Internal routes

- `/api/cron/*` requires the shared cron secret via the `Authorization` header.
- `/api/webhooks/github-org-membership*` requires a valid HMAC-SHA256 signature in the `x-hub-signature-256` header.

These routes are internal and are not part of the public client contract.
