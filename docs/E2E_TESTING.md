# E2E Testing

End-to-end tests live in `tests/e2e/` and run with Playwright.

## Running the suite

```bash
npx playwright test
```

To run a single spec:

```bash
npx playwright test tests/e2e/status.spec.ts
```

## Security header assertions

Every page and public API response is expected to carry the baseline security
headers configured in `next.config.mjs`:

- `Content-Security-Policy` (CSP)
- `X-Frame-Options` / CSP `frame-ancestors`
- `Referrer-Policy`
- `Strict-Transport-Security` (HSTS) — asserted only in production-like runs

`tests/e2e/helpers.ts` exposes a shared assertion helper that validates these
headers. It is called from the existing specs against `/`, `/register`,
`/status`, `/dashboard`, and a public API route so that a config refactor
cannot silently drop them.

### Production-like runs

HSTS is only meaningful over HTTPS. The helper checks HSTS when the run is
production-like (for example when `PLAYWRIGHT_BASE_URL` points at an HTTPS
origin or `NODE_ENV=production`). In local HTTP runs the HSTS assertion is
skipped, while CSP, frame-ancestors, and Referrer-Policy are always checked.

### Failure paths covered

The helper's tests cover the happy path plus distinct failure paths, including
a missing CSP header and a missing Referrer-Policy header, so regressions
surface with an actionable message naming the offending route and header.
