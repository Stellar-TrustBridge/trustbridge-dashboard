# Architecture

## Overview

The TrustBridge dashboard is a Next.js application that tracks registrations, readiness, and payout operations. API routes live under `src/app/api/` and shared domain logic lives under `src/lib/`.

## Stats caching

Dashboard readiness counts are served from `/api/stats` and the dashboard, backed by a short-lived cache with a TTL of `STATS_CACHE_TTL_MS`.

`invalidateDashboardStatsCache` in `src/lib/registrations.ts` (and the cache-tag equivalent in `src/lib/cache-tags.ts`) must be called after every successful mutating operation so counts reflect reality immediately:

- **Register** — `src/app/api/register/route.ts` invalidates the stats cache after a registration is created.
- **Delete** — the registration delete route invalidates the stats cache after a registration is removed.
- **Restore** — `src/app/api/registrations/[id]/restore/route.ts` invalidates the stats cache after a registration is restored.
- **Recheck** — the recheck route invalidates the stats cache after a recheck completes.

Invalidation only runs after the mutation succeeds; failed or rejected mutations (auth, CSRF, org-scope, pause/freeze, dry-run) leave the cache untouched. This ensures maintainers making payout calls from readiness counts never act on stale data.
