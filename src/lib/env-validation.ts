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
  INVALID_HORIZON_CB_CONFIG: "INVALID_HORIZON_CB_CONFIG",
  INVALID_HORIZON_BATCH_CONCURRENCY: "INVALID_HORIZON_BATCH_CONCURRENCY",
  INVALID_OTEL_CONFIG: "INVALID_OTEL_CONFIG",
} as const;

export type EnvValidationReasonCode =
  (typeof ENV_VALIDATION_REASON_CODES)[keyof typeof ENV_VALIDATION_REASON_CODES];

const MAX_HTTP_URL_LENGTH = 2048;

/**
 * Bounds for the Horizon circuit breaker and batch concurrency settings
 * (documented in docs/ENVIRONMENT.md).
 * - failure_threshold: consecutive failures before the breaker opens.
 * - success_threshold: consecutive successes in half-open before closing.
 * - recovery_ms: milliseconds the breaker stays open before probing.
 * - batch_concurrency: parallel Horizon requests per Wave batch.
 */
export const HORIZON_CB_LIMITS = {
  failure_threshold: { min: 1, max: 100, default: 5 },
  success_threshold: { min: 1, max: 100, default: 2 },
  recovery_ms: { min: 100, max: 600_000, default: 30_000 },
  batch_concurrency: { min: 1, max: 50, default: 5 },
} as const;

/**
 * Strictly parses a base-10 integer Horizon tuning parameter. Rejects values
 * such as "5.5", "10abc", "1e3" or "" instead of truncating them.
 */
function parseHorizonInt(
  name: string,
  raw: string,
  bounds: { min: number; max: number },
  reasonCode: EnvValidationReasonCode,
): number {
  const trimmed = raw.trim();
  const parsed = /^-?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < bounds.min || parsed > bounds.max) {
    throw new Error(
      `${reasonCode}: ${name} must be an integer between ${bounds.min} and ${bounds.max} (received ${JSON.stringify(raw)})`,
    );
  }
  return parsed;
}

/**
 * Validates the Horizon circuit breaker and batch concurrency env vars.
 * Returns the parsed values (falling back to documented defaults when unset).
 */
export function parseHorizonTuningConfig(env: {
  HORIZON_CB_FAILURE_THRESHOLD?: string;
  HORIZON_CB_SUCCESS_THRESHOLD?: string;
  HORIZON_CB_RECOVERY_MS?: string;
  HORIZON_BATCH_CONCURRENCY?: string;
}): {
  failureThreshold: number;
  successThreshold: number;
  recoveryMs: number;
  batchConcurrency: number;
} {
  const failureThreshold =
    env.HORIZON_CB_FAILURE_THRESHOLD === undefined || env.HORIZON_CB_FAILURE_THRESHOLD === ""
      ? HORIZON_CB_LIMITS.failure_threshold.default
      : parseHorizonInt(
          "HORIZON_CB_FAILURE_THRESHOLD",
          env.HORIZON_CB_FAILURE_THRESHOLD,
          HORIZON_CB_LIMITS.failure_threshold,
          ENV_VALIDATION_REASON_CODES.INVALID_HORIZON_CB_CONFIG,
        );

  const successThreshold =
    env.HORIZON_CB_SUCCESS_THRESHOLD === undefined || env.HORIZON_CB_SUCCESS_THRESHOLD === ""
      ? HORIZON_CB_LIMITS.success_threshold.default
      : parseHorizonInt(
          "HORIZON_CB_SUCCESS_THRESHOLD",
          env.HORIZON_CB_SUCCESS_THRESHOLD,
          HORIZON_CB_LIMITS.success_threshold,
          ENV_VALIDATION_REASON_CODES.INVALID_HORIZON_CB_CONFIG,
        );

  const recoveryMs =
    env.HORIZON_CB_RECOVERY_MS === undefined || env.HORIZON_CB_RECOVERY_MS === ""
      ? HORIZON_CB_LIMITS.recovery_ms.default
      : parseHorizonInt(
          "HORIZON_CB_RECOVERY_MS",
          env.HORIZON_CB_RECOVERY_MS,
          HORIZON_CB_LIMITS.recovery_ms,
          ENV_VALIDATION_REASON_CODES.INVALID_HORIZON_CB_CONFIG,
        );

  const batchConcurrency =
    env.HORIZON_BATCH_CONCURRENCY === undefined || env.HORIZON_BATCH_CONCURRENCY === ""
      ? HORIZON_CB_LIMITS.batch_concurrency.default
      : parseHorizonInt(
          "HORIZON_BATCH_CONCURRENCY",
          env.HORIZON_BATCH_CONCURRENCY,
          HORIZON_CB_LIMITS.batch_concurrency,
          ENV_VALIDATION_REASON_CODES.INVALID_HORIZON_BATCH_CONCURRENCY,
        );

  return { failureThreshold, successThreshold, recoveryMs, batchConcurrency };
}

/**
 * OpenTelemetry tracing configuration parsed from OTEL_* env vars.
 * Tracing is active only when BOTH `OTEL_TRACES_ENABLED` and
 * `FEATURE_FLAG_OTEL_TRACES` are truthy (see docs/ENVIRONMENT.md).
 */
export interface OtelTracingConfig {
  enabled: boolean;
  endpoint?: string;
  serviceName: string;
}

export const OTEL_TRACING_LIMITS = {
  service_name_max_length: 128,
  default_service_name: "trustbridge-dashboard",
} as const;

function parseOtelBool(name: string, raw: string | undefined): boolean {
  if (raw === undefined || raw.trim() === "") return false;
  const normalized = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(
    `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: ${name} must be a boolean (true/false/1/0/yes/no/on/off) (received ${JSON.stringify(raw)})`,
  );
}

/**
 * Validates OTEL_* tracing env vars. `OTEL_EXPORTER_OTLP_ENDPOINT` must be a
 * well-formed http(s) URL and HTTPS when NODE_ENV is production. Tracing is
 * enabled only when both `OTEL_TRACES_ENABLED` and `FEATURE_FLAG_OTEL_TRACES`
 * are truthy.
 */
export function parseOtelTracingConfig(env: {
  OTEL_TRACES_ENABLED?: string;
  FEATURE_FLAG_OTEL_TRACES?: string;
  OTEL_EXPORTER_OTLP_ENDPOINT?: string;
  OTEL_SERVICE_NAME?: string;
  NODE_ENV?: string;
}): OtelTracingConfig {
  const tracesEnabled = parseOtelBool("OTEL_TRACES_ENABLED", env.OTEL_TRACES_ENABLED);
  const featureFlag = parseOtelBool("FEATURE_FLAG_OTEL_TRACES", env.FEATURE_FLAG_OTEL_TRACES);
  const enabled = tracesEnabled && featureFlag;

  const rawEndpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT;
  let endpoint: string | undefined;
  if (rawEndpoint !== undefined && rawEndpoint.trim() !== "") {
    const trimmed = rawEndpoint.trim();
    if (trimmed.length > MAX_HTTP_URL_LENGTH) {
      throw new Error(
        `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: OTEL_EXPORTER_OTLP_ENDPOINT must be at most ${MAX_HTTP_URL_LENGTH} characters`,
      );
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error(
        `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: OTEL_EXPORTER_OTLP_ENDPOINT must be a valid URL (received ${JSON.stringify(rawEndpoint)})`,
      );
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(
        `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: OTEL_EXPORTER_OTLP_ENDPOINT must use http or https (received ${JSON.stringify(rawEndpoint)})`,
      );
    }
    if (env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      throw new Error(
        `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: OTEL_EXPORTER_OTLP_ENDPOINT must use https in production (received ${JSON.stringify(rawEndpoint)})`,
      );
    }
    endpoint = trimmed;
  }

  const rawServiceName = env.OTEL_SERVICE_NAME;
  let serviceName: string = OTEL_TRACING_LIMITS.default_service_name;
  if (rawServiceName !== undefined && rawServiceName.trim() !== "") {
    const trimmed = rawServiceName.trim();
    if (trimmed.length > OTEL_TRACING_LIMITS.service_name_max_length) {
      throw new Error(
        `${ENV_VALIDATION_REASON_CODES.INVALID_OTEL_CONFIG}: OTEL_SERVICE_NAME must be at most ${OTEL_TRACING_LIMITS.service_name_max_length} characters`,
      );
    }
    serviceName = trimmed;
  }

  return { enabled, endpoint, serviceName };
}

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
    .refine((value) => !isPlaceholderUrl(value), `${name} must not be a placeholder value`)
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, `${name} must be a valid http(s) URL`);
}
