import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { composeBannerMessage } from "@/lib/wave-status";
import { getWavePublicStatus } from "@/lib/wave-status-server";

describe("getWavePublicStatus", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");

  it("returns ok status with no freeze or lag signals", async () => {
    const status = await getWavePublicStatus({
      now,
      freezeState: { active: false },
      lagState: {
        status: "ok",
        reason: "ok",
        sinceLastSuccessMs: 60_000,
        thresholdMs: 900_000,
      },
    });

    expect(status.overallStatus).toBe("ok");
    expect(status.freeze).toEqual({
      active: false,
      reason: null,
      start: null,
      end: null,
    });
    expect(status.queueLag.status).toBe("ok");
    expect(status.queueLag.sinceLastSuccessMs).toBe(60_000);
    expect(status.computedAt).toBe(now.toISOString());
  });

  it("returns frozen status with an active freeze signal", async () => {
    const status = await getWavePublicStatus({
      now,
      freezeState: {
        active: true,
        reason: "Wave payout freeze",
        start: new Date("2025-12-31T00:00:00.000Z"),
        end: new Date("2026-01-02T00:00:00.000Z"),
      },
      lagState: {
        status: "ok",
        reason: "ok",
        sinceLastSuccessMs: 60_000,
        thresholdMs: 900_000,
      },
    });

    expect(status.overallStatus).toBe("frozen");
    expect(status.freeze.active).toBe(true);
    expect(status.freeze.reason).toBe("Wave payout freeze");
    expect(status.freeze.start).toBe("2025-12-31T00:00:00.000Z");
    expect(status.freeze.end).toBe("2026-01-02T00:00:00.000Z");
  });

  it("returns degraded status when lag is above the threshold (stalled)", async () => {
    const status = await getWavePublicStatus({
      now,
      freezeState: { active: false },
      lagState: {
        status: "stalled",
        reason: "sync_stalled",
        sinceLastSuccessMs: 3_700_000,
        thresholdMs: 900_000,
      },
    });

    expect(status.overallStatus).toBe("degraded");
    expect(status.queueLag.status).toBe("stalled");
    expect(status.queueLag.sinceLastSuccessMs).toBeGreaterThan(
      status.queueLag.thresholdMs
    );
  });

  it("builds the banner message through composeBannerMessage", async () => {
    const freezeState = {
      active: true,
      reason: "Roster frozen for payout",
    };
    const lagState = {
      status: "stalled",
      reason: "sync_stalled",
      sinceLastSuccessMs: 3_700_000,
      thresholdMs: 900_000,
    };

    const status = await getWavePublicStatus({
      now,
      freezeState,
      lagState,
    });

    const expected = composeBannerMessage(
      status.overallStatus,
      status.freeze.reason,
      status.queueLag.reason
    );

    expect(status.message).toBe(expected);
    expect(status.overallStatus).toBe("frozen_and_degraded");
  });
});
