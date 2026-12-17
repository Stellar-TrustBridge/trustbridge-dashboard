/**
 * Centralized pagination limits.
 *
 * Single source of truth for default and maximum page sizes used by
 * paginated API routes and cursor pagination helpers. Keeping these in one
 * module prevents divergent limits between endpoints and Wave API clients.
 */
export const PAGINATION_DEFAULT_LIMIT = 25;
export const PAGINATION_MAX_LIMIT = 100;
