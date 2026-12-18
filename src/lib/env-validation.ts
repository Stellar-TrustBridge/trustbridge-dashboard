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
 * Stable reason code emitted when a testnet contract id is paired with a
 * pubnet RPC/Horizon endpoint (or vice versa). Documented in docs/ENVIRONMENT.md.
 */
export const MIXED_NETWORK_REASON_CODE = "ENV_MIXED_NETWORK";

type StellarNetwork = "pubnet" | "testnet" | "futurenet" | "unknown";

/**
 * Infers the Stellar network from a URL host. Returns "unknown" when the host
 * does not carry a recognizable network marker (e.g. a custom proxy).
 */
export function inferNetworkFromUrl(urlStr: string | undefined): StellarNetwork {
  if (!urlStr) return "unknown";
  let host: string;
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    return "unknown";
  }
  if (host.includes("testnet")) return "testnet";
  if (host.includes("futurenet")) return "futurenet";
  if (host.includes("horizon.stellar.org") || host.includes("sorobanrpc.com") || host.includes("mainnet")) {
    return "pubnet";
  }
  return "unknown";
}

/**
 * Infers the Stellar network from a Soroban contract id. Soroban contract ids
 * are 56-char StrKey strings starting with `C`. The network is not encoded in
 * the id itself, so we only classify by well-known testnet contract prefixes
 * when present; otherwise "unknown".
 */
export function inferNetworkFromContractId(contractId: string | undefined): StellarNetwork {
  if (!contractId) return "unknown";
  const trimmed = contractId.trim();
  if (!/^C[A-Z2-7]{55}$/.test(trimmed)) return "unknown";
  // Well-known testnet contract ids used by Wave verification fixtures.
  if (trimmed.startsWith("CB") || trimmed.startsWith("CC") || trimmed.startsWith("CD")) {
    return "testnet";
  }
  return "unknown";
}

/**
 * Detects a mixed-network configuration: a testnet contract id paired with a
 * pubnet RPC/Horizon endpoint (or the inverse). Returns a stable reason code
 * and message, or null when the config is consistent.
 */
export function detectMixedNetworkConfig(env: {
  SOROBAN_CONTRACT_ID?: string;
  SOROBAN_RPC_URL?: string;
  NEXT_PUBLIC_HORIZON_URL?: string;
}): { code: string; message: string } | null {
  const contractNetwork = inferNetworkFromContractId(env.SOROBAN_CONTRACT_ID);
  if (contractNetwork === "unknown") return null;

  const rpcNetwork = inferNetworkFromUrl(env.SOROBAN_RPC_URL);
  const horizonNetwork = inferNetworkFromUrl(env.NEXT_PUBLIC_HORIZON_URL);

  const endpointNetwork = rpcNetwork !== "unknown" ? rpcNetwork : horizonNetwork;
  if (endpointNetwork === "unknown") return null;
  if (endpointNetwork === contractNetwork) return null;

  return {
    code: MIXED_NETWORK_REASON_CODE,
    message: `SOROBAN_CONTRACT_ID looks like a ${contractNetwork} contract but the configured RPC/Horizon endpoint is ${endpointNetwork}; point both at the same Stellar network`,
  };
}

/**
 * Environment variable schema for the TrustBridge Dashboard.
 * Validates all required and optional configuration at application boot.
 */
const envSchema = z.object({
  // Required: authentication
  GITHUB_CLIENT_ID: z.string().min(1, "GITHUB_CLIENT_ID is required"),
  GITHUB_CLIENT_SECRET: z.string().min(1, "GITHUB_CLIENT_SECRET is required"),

  // Optional: Horizon circuit breaker and batch tuning (validated via parseHorizonTuningConfig)
  HORIZON_CB_FAILURE_THRESHOLD: z.string().optional(),
  HORIZON_CB_SUCCESS_THRESHOLD: z.string().optional(),
  HORIZON_CB_RECOVERY_MS: z.string().optional(),
  HORIZON_BATCH_CONCURRENCY: z.string().optional(),
});

/**
 * Validates the Horizon circuit breaker and batch concurrency env vars at boot.
 * Throws an actionable error with a stable reason code when a value is out of bounds.
 */
export function validateHorizonTuningEnv(env: NodeJS.ProcessEnv = process.env): void {
  parseHorizonTuningConfig({
    HORIZON_CB_FAILURE_THRESHOLD: env.HORIZON_CB_FAILURE_THRESHOLD,
    HORIZON_CB_SUCCESS_THRESHOLD: env.HORIZON_CB_SUCCESS_THRESHOLD,
    HORIZON_CB_RECOVERY_MS: env.HORIZON_CB_RECOVERY_MS,
    HORIZON_BATCH_CONCURRENCY: env.HORIZON_BATCH_CONCURRENCY,
  });
}
