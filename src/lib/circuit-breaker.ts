export type CircuitBreakerState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  failureThreshold: number;
  successThreshold: number;
  recoveryTimeoutMs: number;
}

export interface CircuitBreakerTripEvent {
  trippedAt: number;
  failureCountAtTrip: number;
  recoveredAt: number | null;
}

/**
 * A maintainer-initiated force-open. Unlike a failure trip, a manual trip is
 * always paired with a reason and an auto-expiry so incidents cannot leave a
 * breaker stuck open indefinitely.
 */
export interface CircuitBreakerManualTrip {
  reason: string;
  forcedBy: string;
  forcedAt: number;
  expiresAt: number;
}

const MAX_TRIP_HISTORY = 20;
const MAX_FORCE_OPEN_REASON_LENGTH = 500;
const MAX_FORCE_OPEN_DURATION_MS = 24 * 60 * 60 * 1000;
const MIN_FORCE_OPEN_DURATION_MS = 1000;

/**
 * Bounds for the HORIZON_CB_* environment variables. Kept in sync with the
 * validation in src/lib/env-validation.ts and documented in
 * docs/ENVIRONMENT.md so the breaker and startup checks agree on limits.
 */
export const CIRCUIT_BREAKER_ENV_BOUNDS = {
  failureThreshold: { min: 1, max: 100, default: 5 },
  successThreshold: { min: 1, max: 100, default: 2 },
  recoveryTimeoutMs: { min: 100, max: 600000, default: 30000 },
} as const;

function parseBoundedInt(
  raw: string | undefined,
  bounds: { min: number; max: number; default: number }
): number {
  const parsed = Number.parseInt(raw ?? String(bounds.default), 10);
  if (!Number.isFinite(parsed)) {
    return bounds.default;
  }
  if (parsed < bounds.min || parsed > bounds.max) {
    return bounds.default;
  }
  return parsed;
}

/**
 * Resolve the breaker options from the current environment. Exported so
 * metrics surfaces can report live config (matching rate-limit behavior)
 * instead of import-time snapshots.
 */
export function getDefaultOptions(): CircuitBreakerOptions {
  return {
    failureThreshold: parseBoundedInt(
      process.env.HORIZON_CB_FAILURE_THRESHOLD,
      CIRCUIT_BREAKER_ENV_BOUNDS.failureThreshold
    ),
    successThreshold: parseBoundedInt(
      process.env.HORIZON_CB_SUCCESS_THRESHOLD,
      CIRCUIT_BREAKER_ENV_BOUNDS.successThreshold
    ),
    recoveryTimeoutMs: parseBoundedInt(
      process.env.HORIZON_CB_RECOVERY_MS,
      CIRCUIT_BREAKER_ENV_BOUNDS.recoveryTimeoutMs
    ),
  };
}

export class CircuitBreaker {
  private state: CircuitBreakerState = "CLOSED";
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime: number | null = null;
  private totalTrips = 0;
  private tripHistory: CircuitBreakerTripEvent[] = [];
  private currentTrip: CircuitBreakerTripEvent | null = null;
  private manualTrip: CircuitBreakerManualTrip | null = null;

  constructor(private options: CircuitBreakerOptions = getDefaultOptions()) {}

  getState(): CircuitBreakerState {
    this.expireManualTripIfNeeded();
    return this.state;
  }

  getOptions(): CircuitBreakerOptions {
    return { ...this.options };
  }

  getManualTrip(): CircuitBreakerManualTrip | null {
    this.expireManualTripIfNeeded();
    return this.manualTrip ? { ...this.manualTrip } : null;
  }

  getMetrics(): {
    state: CircuitBreakerState;
    failureCount: number;
    successCount: number;
    lastFailureTime: number | null;
    totalTrips: number;
    recentTrips: CircuitBreakerTripEvent[];
    manualTrip: CircuitBreakerManualTrip | null;
    options: CircuitBreakerOptions;
    processLocal: boolean;
  } {
    this.expireManualTripIfNeeded();
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
      totalTrips: this.totalTrips,
      recentTrips: [...this.tripHistory],
      manualTrip: this.manualTrip ? { ...this.manualTrip } : null,
      options: { ...this.options },
      processLocal: true,
    };
  }

  /**
   * Force the breaker open for a bounded window. Idempotent: re-forcing an
   * already-open breaker replaces the manual trip (and its expiry) rather than
   * stacking state. Throws CircuitBreakerForceOpenError on invalid input.
   */
  forceOpen(input: {
    reason: string;
    forcedBy: string;
    durationMs: number;
  }): CircuitBreakerManualTrip {
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    const forcedBy =
      typeof input.forcedBy === "string" ? input.forcedBy.trim() : "";
    const { durationMs } = input;

    if (!reason) {
      throw new CircuitBreakerForceOpenError(
        "missing_reason",
        "A non-empty reason is required to force-open a breaker."
      );
    }
    if (reason.length > MAX_FORCE_OPEN_REASON_LENGTH) {
      throw new CircuitBreakerForceOpenError(
        "reason_too_long",
        `Reason must be at most ${MAX_FORCE_OPEN_REASON_LENGTH} characters.`
      );
    }
    if (!forcedBy) {
      throw new CircuitBreakerForceOpenError(
        "missing_actor",
        "A non-empty actor is required to force-open a breaker."
      );
    }
    if (
      !Number.isFinite(durationMs) ||
      durationMs < MIN_FORCE_OPEN_DURATION_MS ||
      durationMs > MAX_FORCE_OPEN_DURATION_MS
    ) {
      throw new CircuitBreakerForceOpenError(
        "invalid_duration",
        `durationMs must be between ${MIN_FORCE_OPEN_DURATION_MS} and ${MAX_FORCE_OPEN_DURATION_MS}.`
      );
    }

    const now = Date.now();
    this.state = "OPEN";
    this.successCount = 0;
    this.lastFailureTime = now;
    this.manualTrip = {
      reason,
      forcedBy,
      forcedAt: now,
      expiresAt: now + durationMs,
    };
    return { ...this.manualTrip };
  }

  /**
   * Clear a manual force-open early. Returns the cleared trip, or null when no
   * manual trip was active. Idempotent.
   */
  clearManualTrip(): CircuitBreakerManualTrip | null {
    this.expireManualTripIfNeeded();
    const cleared = this.manualTrip;
    if (!cleared) {
      return null;
    }
    this.manualTrip = null;
    this.state = "CLOSED";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    return { ...cleared };
  }

  private expireManualTripIfNeeded(): void {
    if (this.manualTrip && Date.now() >= this.manualTrip.expiresAt) {
      this.manualTrip = null;
      this.state = "CLOSED";
      this.failureCount = 0;
      this.successCount = 0;
      this.lastFailureTime = null;
    }
  }

  async call<T>(fn: () => Promise<T>): Promise<T> {
    this.expireManualTripIfNeeded();

    if (this.state === "OPEN") {
      const elapsed = Date.now() - (this.lastFailureTime ?? 0);
      if (elapsed > this.options.recoveryTimeoutMs) {
        this.state = "HALF_OPEN";
        this.successCount = 0;
      } else {
        throw new CircuitBreakerOpenError(
          this.options.recoveryTimeoutMs - elapsed
        );
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess() {
    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.options.successThreshold) {
        if (this.currentTrip) {
          this.currentTrip.recoveredAt = Date.now();
          this.currentTrip = null;
        }
        this.state = "CLOSED";
        this.failureCount = 0;
        this.successCount = 0;
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    const wasClosed = this.state === "CLOSED";
    const wasHalfOpen = this.state === "HALF_OPEN";

    if (wasHalfOpen) {
      this.state = "OPEN";
      this.successCount = 0;
    } else if (wasClosed && this.failureCount >= this.options.failureThreshold) {
      this.state = "OPEN";
      this.totalTrips++;
      this.currentTrip = {
        trippedAt: Date.now(),
        failureCountAtTrip: this.failureCount,
        recoveredAt: null,
      };
      this.tripHistory.push(this.currentTrip);
      if (this.tripHistory.length > MAX_TRIP_HISTORY) {
        this.tripHistory.shift();
      }
    } else if (!wasHalfOpen && this.state === "OPEN" && this.currentTrip) {
      this.currentTrip.failureCountAtTrip = this.failureCount;
    }
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor(public readonly remainingMs: number) {
    super(`Circuit breaker is open. Retry after ${remainingMs}ms.`);
    this.name = "CircuitBreakerOpenError";
  }
}

export type CircuitBreakerForceOpenReasonCode =
  | "missing_reason"
  | "reason_too_long"
  | "missing_actor"
  | "invalid_duration";

export class CircuitBreakerForceOpenError extends Error {
  constructor(
    public readonly code: CircuitBreakerForceOpenReasonCode,
    message: string
  ) {
    super(message);
    this.name = "CircuitBreakerForceOpenError";
  }
}
