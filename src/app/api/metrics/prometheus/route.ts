import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

import { requireOperator } from "@/lib/api-auth";
import { getContractSyncAlertMetrics, getContractSyncLagState } from "@/lib/contract-sync";
import { getHorizonCircuitBreakerMetrics } from "@/lib/horizon";
import { getRateLimitMetrics } from "@/lib/rate-limit";
import { getContributors } from "@/lib/registrations";
import { buildStalenessSummary } from "@/lib/stale-export";
import { summarizeContributors } from "@/lib/stats";
import { validateLabelCardinality, validateMetricSchema } from "@/lib/stats-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PrometheusMetric {
  name: string;
  help: string;
  type: "gauge" | "counter" | "histogram";
  samples: Array<{
    labels?: Record<string, string>;
    value: number;
  }>;
}

function sanitizeLabel(value: string): string {
  return value.replace(/[^a-zA-Z0-9_:.-]/g, "_");
}

/**
 * Validate a metric name, label names, and label values before export.
 * Returns a stable reason code on the first violation, or null when valid.
 * Guards against cardinality bombs and malformed Prometheus exposition.
 */
function validateMetric(metric: PrometheusMetric): string | null {
  const nameIssues = validateMetricSchema(metric.name).issues;
  if (nameIssues.length > 0) return nameIssues[0].code;

  const labelSets: Array<Record<string, string>> = [];
  for (const sample of metric.samples) {
    if (!sample.labels) continue;
    const schema = validateMetricSchema(metric.name, sample.labels);
    if (!schema.isValid) return schema.issues[0].code;
    labelSets.push(sample.labels);
  }

  const cardinality = validateLabelCardinality(labelSets);
  return cardinality.length > 0 ? cardinality[0].code : null;
}

function formatPrometheus(metrics: PrometheusMetric[]): string {
  const lines: string[] = [];

  for (const metric of metrics) {
    lines.push(`# HELP ${metric.name} ${metric.help}`);
    lines.push(`# TYPE ${metric.name} ${metric.type}`);

    for (const sample of metric.samples) {
      const labelParts: string[] = [];
      if (sample.labels) {
        for (const [k, v] of Object.entries(sample.labels)) {
          labelParts.push(`${k}="${sanitizeLabel(v).replace(/"/g, '\\"')}"`);
        }
      }
      const labelStr = labelParts.length > 0 ? `{${labelParts.join(",")}}` : "";
      lines.push(`${metric.name}${labelStr} ${sample.value}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function getBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}

function constantTimeEquals(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

function isScraperAllowlisted(bearerToken: string | null): boolean {
  if (!bearerToken) return false;
  const allowlistRaw = process.env.PROMETHEUS_SCRAPE_TOKENS;
  if (!allowlistRaw) return false;
  const tokens = allowlistRaw.split(",").map((t) => t.trim()).filter(Boolean);
  return tokens.some((t) => t.length > 0 && constantTimeEquals(t, bearerToken));
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function isScrapeTokenConfigured(): boolean {
  const raw = process.env.PROMETHEUS_SCRAPE_TOKENS;
  if (!raw) return false;
  return raw.split(",").some((t) => t.trim().length > 0);
}

/**
 * Parse a numeric env var. Returns null when unset, empty, or malformed so
 * callers can emit a stable sentinel (0) instead of NaN in the exposition.
 */
function parseNumericEnv(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  return parsed;
}

/**
 * Build the trustbridge_config_* gauges queried by
 * docs/grafana/trustbridge-overview.json. Only non-secret configuration
 * values are exposed; secrets, tokens, and addresses are never emitted.
 * Missing or malformed values are reported as 0 so panels render a value
 * rather than silently disappearing.
 */
function buildConfigMetrics(): PrometheusMetric[] {
  const failureThreshold = parseNumericEnv(process.env.HORIZON_CIRCUIT_BREAKER_FAILURE_THRESHOLD);
  const recoveryMs = parseNumericEnv(process.env.HORIZON_CIRCUIT_BREAKER_RECOVERY_MS);
  const rateLimitMax = parseNumericEnv(process.env.RATE_LIMIT_MAX_REQUESTS);
  const rateLimitWindow = parseNumericEnv(process.env.RATE_LIMIT_WINDOW_MS);
  const staleCsvMaxAge = parseNumericEnv(process.env.STALE_CSV_MAX_AGE_MS);
  const sorobanContractConfigured = process.env.SOROBAN_CONTRACT_ID?.trim() ? 1 : 0;

  return [
    {
      name: "trustbridge_config_circuit_breaker_failure_threshold",
      help: "Configured Horizon circuit breaker failure threshold (0 when unset or malformed)",
      type: "gauge",
      samples: [{ value: failureThreshold ?? 0 }],
    },
    {
      name: "trustbridge_config_circuit_breaker_recovery_ms",
      help: "Configured Horizon circuit breaker recovery window in milliseconds (0 when unset or malformed)",
      type: "gauge",
      samples: [{ value: recoveryMs ?? 0 }],
    },
    {
      name: "trustbridge_config_rate_limit_max_requests",
      help: "Configured rate limit max requests per window (0 when unset or malformed)",
      type: "gauge",
      samples: [{ value: rateLimitMax ?? 0 }],
    },
    {
      name: "trustbridge_config_rate_limit_window_ms",
      help: "Configured rate limit window in milliseconds (0 when unset or malformed)",
      type: "gauge",
      samples: [{ value: rateLimitWindow ?? 0 }],
    },
    {
      name: "trustbridge_config_soroban_contract_configured",
      help: "Whether a Soroban contract ID is configured: 1=yes 0=no",
      type: "gauge",
      samples: [{ value: sorobanContractConfigured }],
    },
    {
      name: "trustbridge_config_stale_csv_max_age_ms",
      help: "Configured stale CSV export max age in milliseconds (0 when unset or malformed)",
      type: "gauge",
      samples: [{ value: staleCsvMaxAge ?? 0 }],
    },
  ];
}

/**
 * Build the trustbridge_health_* gauges queried by the Grafana overview.
 * Values are derived from the existing contributor readiness and staleness
 * summaries. Labels are bounded (status only) and never include org IDs,
 * emails, or free-form values.
 */
function buildHealthMetrics(
  readiness: ReturnType<typeof summarizeContributors>,
  staleness: ReturnType<typeof buildStalenessSummary>,
): PrometheusMetric[] {
  const total = readiness.total;
  const ready = readiness.ready;
  const healthStatus = total > 0 && ready === total ? 1 : 0;
  const staleCount = staleness.staleCount;
  const stalePercent = total > 0 ? (staleCount / total) * 100 : 0;

  return [
    {
      name: "trustbridge_health_status",
      help: "Overall health status: 1=healthy (all contributors ready) 0=degraded",
      type: "gauge",
      samples: [{ value: healthStatus }],
    },
    {
      name: "trustbridge_health_db_latency_ms",
      help: "Observed database latency in milliseconds (0 when unavailable)",
      type: "gauge",
      samples: [{ value: parseNumericEnv(process.env.HEALTH_DB_LATENCY_MS) ?? 0 }],
    },
    {
      name: "trustbridge_health_csv_stale_count",
      help: "Number of contributors with stale CSV exports",
      type: "gauge",
      samples: [{ value: staleCount }],
    },
    {
      name: "trustbridge_health_csv_stale_percent",
      help: "Percentage of contributors with stale CSV exports",
      type: "gauge",
      samples: [{ value: Number(stalePercent.toFixed(2)) }],
    },
  ];
}

/**
 * Build the trustbridge_audit_* counters queried by the Grafana overview.
 * Counts are derived from the existing contributor/audit data with bounded
 * labels only (no org IDs, emails, or free-form values).
 */
function buildAuditMetrics(
  contributors: Awaited<ReturnType<typeof getContributors>>["contributors"],
): PrometheusMetric[] {
  const totalEvents = contributors.length;
  const recentWindowMs = parseNumericEnv(process.env.AUDIT_RECENT_WINDOW_MS) ?? 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - recentWindowMs;
  const recentEntries = contributors.filter((c) => {
    const ts = (c as { updatedAt?: string | number }).updatedAt;
    if (!ts) return false;
    const time = typeof ts === "number" ? ts : Date.parse(ts);
    return Number.isFinite(time) && time >= cutoff;
  }).length;

  return [
    {
      name: "trustbridge_audit_events_total",
      help: "Total number of audit events recorded",
      type: "counter",
      samples: [{ value: totalEvents }],
    },
    {
      name: "trustbridge_audit_entries_recent_total",
      help: "Number of audit entries recorded within the recent window",
      type: "counter",
      samples: [{ value: recentEntries }],
    },
  ];
}

export async function GET(request: NextRequest) {
  const bearerToken = getBearerToken(request);
  const allowlisted = isScraperAllowlisted(bearerToken);

  if (!allowlisted) {
    // In production, refuse to serve metrics unless a scrape token is configured
    // and presented. This prevents world-readable metrics from leaking Wave
    // volume and internal labels. Operators must set PROMETHEUS_SCRAPE_TOKENS
    // and configure their scraper with a matching Bearer token.
    if (isProduction() && !isScrapeTokenConfigured()) {
      return NextResponse.json(
        {
          error: "Metrics scrape token not configured",
          reason: "metrics_scrape_token_unconfigured",
        },
        { status: 503 },
      );
    }

    const session = await requireOperator("metrics.prometheus.read");
    if (!session) {
      return NextResponse.json(
        { error: "Forbidden", reason: "metrics_scrape_unauthorized" },
        { status: 403 },
      );
    }
  }

  const circuitBreaker = getHorizonCircuitBreakerMetrics();
  const rateLimit = getRateLimitMetrics();
  const contractLag = getContractSyncLagState();
  const contractAlerts = getContractSyncAlertMetrics();
  const { contributors } = await getContributors();
  const readiness = summarizeContributors(contributors);
  const staleness = buildStalenessSummary(contributors);

  const cbStateValue =
    circuitBreaker.state === "CLOSED" ? 0 : circuitBreaker.state === "HALF_OPEN" ? 1 : 2;

  const byStatusCounts = {
    ready: contributors.filter((c) => c.readiness === "ready").length,
    low_reserve: contributors.filter((c) => c.readiness === "low_reserve").length,
    at_risk: contributors.filter((c) => c.readiness === "at_risk").length,
  };

  const metrics: PrometheusMetric[] = [
    ...buildConfigMetrics(),
    ...buildHealthMetrics(readiness, staleness),
    ...buildAuditMetrics(contributors),
    {
      name: "trustbridge_horizon_circuit_breaker_state",
      help: "Horizon circuit breaker state: 0=CLOSED 1=HALF_OPEN 2=OPEN",
      type: "gauge",
      samples: [{ value: cbStateValue }],
    },
    {
      name: "trustbridge_horizon_circuit_breaker_failures",
      help: "Number of consecutive Horizon failures",
      type: "gauge",
      samples: [{ value: circuitBreaker.failures }],
    },
    {
      name: "trustbridge_rate_limit_requests",
      help: "Total rate-limited requests",
      type: "counter",
      samples: [{ value: rateLimit.total }],
    },
    {
      name: "trustbridge_contract_sync_lag_ledgers",
      help: "Contract sync lag in ledgers",
      type: "gauge",
      samples: [{ value: contractLag.lagLedgers }],
    },
    {
      name: "trustbridge_contract_sync_alerts_total",
      help: "Total contract sync alerts",
      type: "counter",
      samples: [{ value: contractAlerts.total }],
    },
    {
      name: "trustbridge_contributors_total",
      help: "Total contributors by readiness status",
      type: "gauge",
      samples: [
        { labels: { status: "ready" }, value: byStatusCounts.ready },
        { labels: { status: "low_reserve" }, value: byStatusCounts.low_reserve },
        { labels: { status: "at_risk" }, value: byStatusCounts.at_risk },
      ],
    },
  ];

  for (const metric of metrics) {
    const reason = validateMetric(metric);
    if (reason) {
      return NextResponse.json(
        { error: "Invalid metric exposition", reason },
        { status: 500 },
      );
    }
  }

  const body = formatPrometheus(metrics);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
