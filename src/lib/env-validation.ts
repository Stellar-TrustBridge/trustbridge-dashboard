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
} as const;

export type EnvValidationReasonCode =
  (typeof ENV_VALIDATION_REASON_CODES)[keyof typeof ENV_VALIDATION_REASON_CODES];

const MAX_HTTP_URL_LENGTH = 2048;
const MAX_CRON_EXPORT_EMAIL_LENGTH = 254;
const MAX_PAGERDUTY_KEY_LENGTH = 256;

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

  // Optional: cron export alerting (see docs/CRON_EXPORT.md)
  CRON_EXPORT_ALERT_WEBHOOK_URL: httpsAlertUrlField("CRON_EXPORT_ALERT_WEBHOOK_URL").optional(),
  CRON_EXPORT_PING_URL: httpsAlertUrlField("CRON_EXPORT_PING_URL").optional(),
  CRON_EXPORT_EMAIL: cronExportEmailField("CRON_EXPORT_EMAIL").optional(),
  CRON_EXPORT_ALERT_PAGERDUTY_KEY: pagerDutyKeyField("CRON_EXPORT_ALERT_PAGERDUTY_KEY").optional(),
});

/**
 * Validates cron export alert environment variables in isolation. Returns a
 * stable reason code and a message that never includes the PagerDuty key.
 */
export function validateCronExportAlertEnv(env: {
  CRON_EXPORT_ALERT_WEBHOOK_URL?: string;
  CRON_EXPORT_PING_URL?: string;
  CRON_EXPORT_EMAIL?: string;
  CRON_EXPORT_ALERT_PAGERDUTY_KEY?: string;
}): { code: EnvValidationReasonCode; message: string } | null {
  const checks: Array<{
    name: keyof typeof env;
    code: EnvValidationReasonCode;
    validate: (value: string) => boolean;
    message: string;
  }> = [
    {
      name: "CRON_EXPORT_ALERT_WEBHOOK_URL",
      code: ENV_VALIDATION_REASON_CODES.CRON_EXPORT_ALERT_WEBHOOK_URL_INVALID,
      validate: (value) => httpsAlertUrlField("CRON_EXPORT_ALERT_WEBHOOK_URL").safeParse(value).success,
      message: "CRON_EXPORT_ALERT_WEBHOOK_URL must be an https:// URL with a real host",
    },
    {
      name: "CRON_EXPORT_PING_URL",
      code: ENV_VALIDATION_REASON_CODES.CRON_EXPORT_PING_URL_INVALID,
      validate: (value) => httpsAlertUrlField("CRON_EXPORT_PING_URL").safeParse(value).success,
      message: "CRON_EXPORT_PING_URL must be an https:// URL with a real host",
    },
    {
      name: "CRON_EXPORT_EMAIL",
      code: ENV_VALIDATION_REASON_CODES.CRON_EXPORT_EMAIL_INVALID,
      validate: (value) => cronExportEmailField("CRON_EXPORT_EMAIL").safeParse(value).success,
      message: "CRON_EXPORT_EMAIL must be a valid email address",
    },
    {
      name: "CRON_EXPORT_ALERT_PAGERDUTY_KEY",
      code: ENV_VALIDATION_REASON_CODES.CRON_EXPORT_ALERT_PAGERDUTY_KEY_INVALID,
      validate: (value) => pagerDutyKeyField("CRON_EXPORT_ALERT_PAGERDUTY_KEY").safeParse(value).success,
      message: "CRON_EXPORT_ALERT_PAGERDUTY_KEY must be a valid PagerDuty routing key",
    },
  ];

  for (const check of checks) {
    const value = env[check.name];
    if (value === undefined) continue;
    if (!check.validate(value)) {
      return { code: check.code, message: check.message };
    }
  }

  return null;
}
