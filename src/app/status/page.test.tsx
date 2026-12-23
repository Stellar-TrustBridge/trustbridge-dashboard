import React from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { runHealthChecks } = vi.hoisted(() => ({
  runHealthChecks: vi.fn(),
}));

vi.mock("@/lib/health", () => ({
  runHealthChecks,
}));

import StatusPage from "./page";

const baseHealth = {
  status: "ok" as const,
  timestamp: "2026-12-23T10:00:00.000Z",
  checks: {
    database: { status: "ok" as const, latencyMs: 4 },
    queue: { status: "ok" as const, latencyMs: 2 },
    horizon: { status: "ok" as const, latencyMs: 120 },
    sorobanRpc: { status: "ok" as const, latencyMs: 80 },
    csvStaleness: {
      status: "ok" as const,
      staleCount: 0,
      totalCount: 42,
      stalePercent: 0,
      warning: "",
    },
    contractSync: {
      status: "ok" as const,
      lastRunAt: null,
      lag: {
        status: "ok" as const,
        lagStatus: "ok" as const,
        reason: "ok" as const,
        sinceLastSuccessMs: null,
        sinceLastCursorAdvanceMs: null,
        thresholdMs: 0,
        stallThresholdMs: 0,
        cursor: null,
      },
    },
  },
  version: "test",
};

describe("StatusPage", () => {
  afterEach(() => {
    runHealthChecks.mockReset();
  });

  it("renders healthy status with locale-formatted timestamp and checks", async () => {
    runHealthChecks.mockResolvedValue(baseHealth);
    const expectedTime = new Date(baseHealth.timestamp).toLocaleTimeString(undefined, {
      timeStyle: "medium",
    });

    const ui = await StatusPage();
    render(ui);

    expect(screen.getByRole("heading", { name: "Service status" })).toBeInTheDocument();
    expect(screen.getAllByText("Operational").length).toBeGreaterThan(0);
    expect(screen.getByText("All systems operational")).toBeInTheDocument();
    expect(screen.getByText(expectedTime)).toBeInTheDocument();
    expect(screen.getByText("42 contributors tracked")).toBeInTheDocument();
  });

  it("renders degraded status details", async () => {
    runHealthChecks.mockResolvedValue({
      ...baseHealth,
      status: "degraded",
      checks: {
        ...baseHealth.checks,
        csvStaleness: {
          status: "degraded",
          staleCount: 3,
          totalCount: 10,
          stalePercent: 30,
          warning: "Contributor data may be stale",
        },
      },
    });

    const ui = await StatusPage();
    render(ui);

    expect(screen.getByText("Partial degradation")).toBeInTheDocument();
    expect(screen.getByText("Contributor data may be stale")).toBeInTheDocument();
    expect(screen.getAllByText("Degraded").length).toBeGreaterThan(0);
  });

  it("renders down status when checks fail", async () => {
    runHealthChecks.mockResolvedValue({
      ...baseHealth,
      status: "error",
      checks: {
        ...baseHealth.checks,
        database: { status: "error", latencyMs: 0, error: "db down" },
        horizon: { status: "error", latencyMs: 0 },
        sorobanRpc: { status: "error", latencyMs: 0 },
      },
    });

    const ui = await StatusPage();
    render(ui);

    expect(screen.getByText("Service disruption")).toBeInTheDocument();
    expect(screen.getAllByText("Outage").length).toBeGreaterThan(0);
    expect(screen.getByText("Connection failed")).toBeInTheDocument();
  });

  it("renders an unavailable state when health cannot be fetched (empty checks)", async () => {
    runHealthChecks.mockRejectedValue(new Error("boom"));

    const ui = await StatusPage();
    render(ui);

    expect(screen.getByRole("heading", { name: "Service status" })).toBeInTheDocument();
    expect(
      screen.getByText("Unable to fetch status. The service may be starting up.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Components")).not.toBeInTheDocument();
  });
});
