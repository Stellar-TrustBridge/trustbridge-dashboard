/**
 * Server-side Wave status factory, split from `wave-status.ts` so client
 * components can import the pure types/constants without webpack bundling
 * the server-only freeze-window / contract-sync / Prisma graph.
 */
import "server-only";

import { composeBannerMessage, deriveOverallStatus } from "@/lib/wave-status";
import type { WavePublicFreezeSignal, WavePublicLagSignal, WavePublicStatus } from "@/lib/wave-status";

// ---------------------------------------------------------------------------
// Server-side factory (imports server-only dependencies at call time)
// ---------------------------------------------------------------------------

/**
 * Options for `getWavePublicStatus`. Primarily used in tests to inject
 * frozen clocks and pre-computed freeze / lag state rather than reading
 * live environment.
 */
export interface WavePublicStatusOptions {
  /** Injected freeze state (skips `isFreezeWindowActive()` call). */
  freezeState?: { active: boolean; reason?: string; start?: Date; end?: Date };
  /** Injected lag state (skips `getContractSyncLagState()` call). */
  lagState?: {
    status: string;
    reason: string;
    sinceLastSuccessMs: number | null;
    thresholdMs: number;
  };
  /** Override the computed timestamp (for deterministic test snapshots). */
  now?: Date;
}

/**
 * Compute the full Wave public status banner payload.
 *
 * In production (`options` omitted), reads live process state from
 * `isFreezeWindowActive()` and `getContractSyncLagState()`. In tests, inject
 * `options.freezeState` / `options.lagState` to drive every code path without
 * side effects.
 *
 * **Never throws** — if either subsystem fails to read its state, the
 * corresponding signal defaults to the safest non-alarming value so the
 * banner degrades gracefully instead of crashing the route.
 */
export async function getWavePublicStatus(
  options: WavePublicStatusOptions = {}
): Promise<WavePublicStatus> {
  const computedAt = (options.now ?? new Date()).toISOString();

  // ── Freeze signal ─────────────────────────────────────────────────────────
  let freeze: WavePublicFreezeSignal;
  if (options.freezeState !== undefined) {
    freeze = {
      active: options.freezeState.active,
      reason: options.freezeState.reason ?? null,
      start: options.freezeState.start?.toISOString() ?? null,
      end: options.freezeState.end?.toISOString() ?? null,
    };
  } else {
    try {
      // Dynamic import keeps server-only deps out of the pure module graph.
      const { isFreezeWindowActive } = await import("@/lib/freeze-window");
      const status = isFreezeWindowActive();
      freeze = {
        active: status.active,
        reason: status.reason ?? null,
        start: status.start?.toISOString() ?? null,
        end: status.end?.toISOString() ?? null,
      };
    } catch {
      freeze = { active: false, reason: null, start: null, end: null };
    }
  }

  // ── Queue lag signal ───────────────────────────────────────────────────────
  let queueLag: WavePublicLagSignal;
  if (options.lagState !== undefined) {
    queueLag = {
      status: options.lagState.status,
      reason: options.lagState.reason,
      sinceLastSuccessMs: options.lagState.sinceLastSuccessMs,
      thresholdMs: options.lagState.thresholdMs,
    };
  } else {
    try {
      const { getContractSyncLagState } = await import("@/lib/contract-sync");
      const lag = getContractSyncLagState();
      queueLag = {
        status: lag.status,
        reason: lag.reason,
        sinceLastSuccessMs: lag.sinceLastSuccessMs,
        thresholdMs: lag.thresholdMs,
      };
    } catch {
      queueLag = {
        status: "ok",
        reason: "no_data",
        sinceLastSuccessMs: null,
        thresholdMs: 0,
      };
    }
  }

  const overallStatus = deriveOverallStatus(freeze.active, queueLag.status);
  const message = composeBannerMessage(overallStatus, freeze.reason, queueLag.reason);

  return { overallStatus, freeze, queueLag, message, computedAt };
}
