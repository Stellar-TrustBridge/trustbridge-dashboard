# Contributing

## API routes and the OpenAPI spec

Every `route.ts` handler under `src/app/api` must be documented in `src/lib/openapi-spec.ts`.

- The route-coverage test enumerates `src/app/api/**/route.ts`, converts `[param]` segments to `{param}` OpenAPI-style paths, and checks that each path and every exported HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, etc.) is present in the spec.
- If a route is intentionally internal and should not be part of the public spec, add it to the `INTERNAL_ROUTES` allowlist in the coverage test with a short reason explaining why it is excluded.
- Allowlist entries must include a reason and must still match a real route. Stale entries (routes that no longer exist) or entries without a reason fail the test.
- When adding or changing an API route, update `src/lib/openapi-spec.ts` (and regenerate the client with `scripts/generate-openapi-client.mjs` if applicable) in the same change.

Run the coverage test locally with:

```bash
npx vitest run src/lib/__tests__/openapi-route-coverage.test.ts
```
