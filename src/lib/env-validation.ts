import "server-only";

import { z } from "zod";

import {
  isContractBackedRegistryMode,
  parseRegistryMode,
  VALID_REGISTRY_MODES,
  type RegistryMode,
} from "@/lib/registry-mode";

export const ENV_VALIDATION_REASON_CODES = {
  INVALID_REGISTRY_MODE: "INVALID_REGISTRY_MODE",
  OUTBOX_WORKER_URL_REQUIRED: "OUTBOX_WORKER_URL_REQUIRED",
  CONTRACT_ID_REQUIRED: "CONTRACT_ID_REQUIRED",
  SOROBAN_RPC_URL_REQUIRED: "SOROBAN_RPC_URL_REQUIRED",
  CRON_EXPORT_ALERT_WEBHOOK_URL_INVALID: "CRON_EXPORT_ALERT_WEBHOOK_URL_INVALID",
  CRON_EXPORT_PING_URL_INVALID: "CRON_EXPORT_PING_URL_INVALID",
  CRON_EXPORT_EMAIL_INVALID: "CRON_EXPORT_EMAIL_INVALID",
  CRON_EXPORT_ALERT_PAGERDUTY_KEY_INVALID: "CRON_EXPORT_ALERT_PAGERDUTY_KEY_INVALID",
  DIGEST_SUPPRESS_EMPTY_INVALID: "DIGEST_SUPPRESS_EMPTY_INVALID",
  DISPUTE_SLA_HOURS_INVALID: "DISPUTE_SLA_HOURS_INVALID",
  ORG_TIMEZONE_INVALID: "ORG_TIMEZONE_INVALID",
  EMAIL_SERVICE_INVALID: "EMAIL_SERVICE_INVALID",
  EMAIL_FROM_INVALID: "EMAIL_FROM_INVALID",
  EMAIL_MAX_ATTEMPTS_INVALID: "EMAIL_MAX_ATTEMPTS_INVALID",
  RESEND_API_KEY_REQUIRED: "RESEND_API_KEY_REQUIRED",
  TREASURY_EXPORT_DEFAULT_PAGE_SIZE_INVALID: "TREASURY_EXPORT_DEFAULT_PAGE_SIZE_INVALID",
  TREASURY_EXPORT_MAX_PAGE_SIZE_INVALID: "TREASURY_EXPORT_MAX_PAGE_SIZE_INVALID",
  TREASURY_EXPORT_PAGE_SIZE_ORDER_INVALID: "TREASURY_EXPORT_PAGE_SIZE_ORDER_INVALID",
  STALE_CSV_MAX_AGE_MS_INVALID: "STALE_CSV_MAX_AGE_MS_INVALID",
  STATS_CACHE_TTL_MS_INVALID: "STATS_CACHE_TTL_MS_INVALID",
  SLOW_QUERY_THRESHOLD_MS_INVALID: "SLOW_QUERY_THRESHOLD_MS_INVALID",
} as const;

export type EnvValidationReasonCode =
  (typeof ENV_VALIDATION_REASON_CODES)[keyof typeof ENV_VALIDATION_REASON_CODES];

const MAX_HTTP_URL_LENGTH = 2048;
const MAX_CRON_EXPORT_EMAIL_LENGTH = 254;
const MAX_PAGERDUTY_KEY_LENGTH = 256;
const MAX_EMAIL_FROM_LENGTH = 254;
const MAX_RESEND_API_KEY_LENGTH = 256;
const MAX_TIMEZONE_LENGTH = 64;

/**
 * Bounds for treasury export pagination and cache/TTL env vars. Documented in
 * docs/ENVIRONMENT.md. All values are positive integers; ceilings keep a
 * misconfigured deployment from turning exports into multi-minute queries.
 */
export const TREASURY_EXPORT_ENV_BOUNDS = {
  TREASURY_EXPORT_DEFAULT_PAGE_SIZE: { min: 1, max: 1000, default: 100 },
  TREASURY_EXPORT_MAX_PAGE_SIZE: { min: 1, max: 1000, default: 500 },
  STALE_CSV_MAX_AGE_MS: { min: 1, max: 86_400_000, default: 3_600_000 },
  STATS_CACHE_TTL_MS: { min: 1, max: 86_400_000, default: 60_000 },
  SLOW_QUERY_THRESHOLD_MS: { min: 1, max: 600_000, default: 1_000 },
} as const;

export type TreasuryExportEnvKey = keyof typeof TREASURY_EXPORT_ENV_BOUNDS;

export interface TreasuryExportEnvConfig {
  defaultPageSize: number;
  maxPageSize: number;
  staleCsvMaxAgeMs: number;
  statsCacheTtlMs: number;
  slowQueryThresholdMs: number;
}

/**
 * Strictly parses a positive base-10 integer env var within documented bounds.
 * Rejects empty, fractional, non-numeric, and out-of-range values instead of
 * silently truncating them.
 */
function parseBoundedPositiveInt(
  name: TreasuryExportEnvKey,
  raw: string | undefined,
  reasonCode: EnvValidationReasonCode,
): number {
  const { min, max, default: fallback } = TREASURY_EXPORT_ENV_BOUNDS[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const trimmed = raw.trim();
  const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(
      `${reasonCode}: ${name} must be a positive integer between ${min} and ${max}`,
    );
  }
  return parsed;
}

/**
 * Parses and validates treasury export pagination and cache/TTL env vars.
 * Enforces default <= max so a page size above the max can never be requested.
 */
export function parseTreasuryExportEnv(
  env: Record<string, string | undefined> = process.env,
): TreasuryExportEnvConfig {
  const defaultPageSize = parseBoundedPositiveInt(
    "TREASURY_EXPORT_DEFAULT_PAGE_SIZE",
    env.TREASURY_EXPORT_DEFAULT_PAGE_SIZE,
    ENV_VALIDATION_REASON_CODES.TREASURY_EXPORT_DEFAULT_PAGE_SIZE_INVALID,
  );
  const maxPageSize = parseBoundedPositiveInt(
    "TREASURY_EXPORT_MAX_PAGE_SIZE",
    env.TREASURY_EXPORT_MAX_PAGE_SIZE,
    ENV_VALIDATION_REASON_CODES.TREASURY_EXPORT_MAX_PAGE_SIZE_INVALID,
  );
  if (defaultPageSize > maxPageSize) {
    throw new Error(
      `${ENV_VALIDATION_REASON_CODES.TREASURY_EXPORT_PAGE_SIZE_ORDER_INVALID}: TREASURY_EXPORT_DEFAULT_PAGE_SIZE (${defaultPageSize}) must be <= TREASURY_EXPORT_MAX_PAGE_SIZE (${maxPageSize})`,
    );
  }
  const staleCsvMaxAgeMs = parseBoundedPositiveInt(
    "STALE_CSV_MAX_AGE_MS",
    env.STALE_CSV_MAX_AGE_MS,
    ENV_VALIDATION_REASON_CODES.STALE_CSV_MAX_AGE_MS_INVALID,
  );
  const statsCacheTtlMs = parseBoundedPositiveInt(
    "STATS_CACHE_TTL_MS",
    env.STATS_CACHE_TTL_MS,
    ENV_VALIDATION_REASON_CODES.STATS_CACHE_TTL_MS_INVALID,
  );
  const slowQueryThresholdMs = parseBoundedPositiveInt(
    "SLOW_QUERY_THRESHOLD_MS",
    env.SLOW_QUERY_THRESHOLD_MS,
    ENV_VALIDATION_REASON_CODES.SLOW_QUERY_THRESHOLD_MS_INVALID,
  );
  return {
    defaultPageSize,
    maxPageSize,
    staleCsvMaxAgeMs,
    statsCacheTtlMs,
    slowQueryThresholdMs,
  };
}

/**
 * Supported email providers. `console` is the local/dev fallback that logs
 * messages instead of sending them; `resend` requires RESEND_API_KEY.
 */
export const VALID_EMAIL_SERVICES = ["console", "resend"] as const;
export type EmailService = (typeof VALID_EMAIL_SERVICES)[number];

/**
 * Bounds for EMAIL_MAX_ATTEMPTS. Documented in docs/NOTIFICATION_PREFERENCES.md.
 */
export const EMAIL_MAX_ATTEMPTS_BOUNDS = { min: 1, max: 10 } as const;

/**
 * Database connection pool configuration parsed from DATABASE_URL.
 */
export interface DatabasePoolConfig {
  connectionLimit?: number;
  poolTimeout?: number;
  idleInTransactionSessionTimeout?: number;
  pgbouncer?: boolean;
  schema?: string;
}

/**
 * Upper bounds for DATABASE_URL pool parameters (documented in docs/ENVIRONMENT.md).
 * - connection_limit: Postgres ships with max_connections=100; a single app
 *   instance asking for more would starve every other client.
 * - pool_timeout: seconds Prisma waits for a free connection.
 * - idle_in_transaction_session_timeout: milliseconds, capped at 24h.
 */
export const DATABASE_POOL_LIMITS = {
  connection_limit: { min: 1, max: 100 },
  pool_timeout: { min: 0, max: 300 },
  idle_in_transaction_session_timeout: { min: 0, max: 86_400_000 },
} as const;

/**
 * Strictly parses a base-10 integer pool parameter. Unlike `parseInt`, values
 * such as "5.5", "10abc", "1e3" or "" are rejected instead of truncated.
 */
function parsePoolInt(
  name: keyof typeof DATABASE_POOL_LIMITS,
  raw: string,
  kind: string,
): number {
  const { min, max } = DATABASE_POOL_LIMITS[name];
  const trimmed = raw.trim();
  const parsed = /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be ${kind} between ${min} and ${max}`);
  }
  return parsed;
}

/**
 * Parses and validates PostgreSQL connection pool and PgBouncer parameters from DATABASE_URL.
 */
export function parseDatabasePoolConfig(urlStr: string): DatabasePoolConfig {
  try {
    const parsedUrl = new URL(urlStr);
    const params = parsedUrl.searchParams;

    const config: DatabasePoolConfig = {};

    const connectionLimitStr = params.get("connection_limit");
    if (connectionLimitStr !== null) {
      config.connectionLimit = parsePoolInt("connection_limit", connectionLimitStr, "a positive integer");
    }

    const poolTimeoutStr = params.get("pool_timeout");
    if (poolTimeoutStr !== null) {
      config.poolTimeout = parsePoolInt("pool_timeout", poolTimeoutStr, "a non-negative integer");
    }

    const idleTimeoutStr = params.get("idle_in_transaction_session_timeout");
    if (idleTimeoutStr !== null) {
      config.idleInTransactionSessionTimeout = parsePoolInt(
        "idle_in_transaction_session_timeout",
        idleTimeoutStr,
        "a non-negative integer",
      );
    }

    const pgbouncerStr = params.get("pgbouncer");
    if (pgbouncerStr !== null) {
      config.pgbouncer = pgbouncerStr.toLowerCase() === "true" || pgbouncerStr === "1";
    }

    const schemaStr = params.get("schema");
    if (schemaStr !== null) {
      config.schema = schemaStr;
    }

    return config;
  } catch (err) {
    if (err instanceof Error && err.message.includes("must be")) {
      throw err;
    }
    throw new Error(`Invalid DATABASE_URL for pool configuration: ${urlStr}`);
  }
}

/**
 * Common placeholder strings accepted by `new URL()` but useless at runtime.
 * Failing fast on these avoids half-booted dashboards pointed at a fake host.
 */
function isPlaceholderUrl(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    !normalized ||
    /<[^>]*>|\.\.\.|change[-_ ]?me|placeholder|replace[-_ ]?me|your[-_ ]?(url|horizon|rpc|worker)|example\.(com|org|net)|^(todo|tbd|none|null|undefined|x+)$/.test(
      normalized
    )
  );
}

/**
 * Required-or-explicitly-optional HTTP(S) URL field. Rejects non-http schemes,
 * oversized URLs, and placeholder values that would otherwise pass Zod's generic `.url()`.
 */
function httpUrlField(name: string) {
  return z
    .string()
    .min(1, `${name} is required`)
    .max(MAX_HTTP_URL_LENGTH, `${name} must be at most ${MAX_HTTP_URL_LENGTH} characters`)
    .url(`${name} must be a valid URL`)
    .refine(
      (value) => {
        if (isPlaceholderUrl(value)) return false;
        try {
          const parsed = new URL(value);
          return (
            (parsed.protocol === "http:" || parsed.protocol === "https:") &&
            Boolean(parsed.hostname)
          );
        } catch {
          return false;
        }
      },
      `${name} must be an http(s) URL with a real host (placeholders are not allowed)`
    );
}

/**
 * Optional HTTPS-only URL field used for cron export alert webhooks and ping
 * URLs. Plaintext HTTP is rejected so export failure details are never sent
 * over an unencrypted channel. Empty strings are treated as unset.
 */
function httpsAlertUrlField(name: string) {
  return z
    .string()
    .max(MAX_HTTP_URL_LENGTH, `${name} must be at most ${MAX_HTTP_URL_LENGTH} characters`)
    .refine(
      (value) => {
        const trimmed = value.trim();
        if (!trimmed) return true;
        if (isPlaceholderUrl(trimmed)) return false;
        try {
          const parsed = new URL(trimmed);
          return parsed.protocol === "https:" && Boolean(parsed.hostname);
        } catch {
          return false;
        }
      },
      `${name} must be an https:// URL with a real host (plaintext http and placeholders are not allowed)`
    );
}

/**
 * Optional cron export alert email field. Validates a conservative email
 * format and rejects oversized values. Empty strings are treated as unset.
 */
function cronExportEmailField(name: string) {
  return z
    .string()
    .max(MAX_CRON_EXPORT_EMAIL_LENGTH, `${name} must be at most ${MAX_CRON_EXPORT_EMAIL_LENGTH} characters`)
    .refine(
      (value) => {
        const trimmed = value.trim();
        if (!trimmed) return true;
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
      },
      `${name} must be a valid email address`
    );
}

/**
 * Optional PagerDuty routing key field. Validates presence/format without ever
 * echoing the key value in error messages. Empty strings are treated as unset.
 */
function pagerDutyKeyField(name: string) {
  return z
    .string()
    .max(MAX_PAGERDUTY_KEY_LENGTH, `${name} must be at most ${MAX_PAGERDUTY_KEY_LENGTH} characters`)
    .refine(
      (value) => {
        const trimmed = value.trim();
        if (!trimmed) return true;
        return /^[A-Za-z0-9_-]{16,}$/.test(trimmed);
      },
      `${name} must be a valid PagerDuty routing key`
    );
}
