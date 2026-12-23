import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CheckRow } from "./CheckRow";

describe("CheckRow", () => {
  it("renders healthy check with label, detail, and latency", () => {
    render(<CheckRow label="Database" status="ok" detail="Connected" latencyMs={12} />);
    expect(screen.getByText("Database")).toBeInTheDocument();
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("12 ms")).toBeInTheDocument();
    expect(screen.getByText("Operational")).toBeInTheDocument();
  });

  it("renders degraded check without latency", () => {
    render(
      <CheckRow label="Data freshness" status="degraded" detail="Contributor data may be stale" />
    );
    expect(screen.getByText("Data freshness")).toBeInTheDocument();
    expect(screen.getByText("Contributor data may be stale")).toBeInTheDocument();
    expect(screen.getByText("Degraded")).toBeInTheDocument();
    expect(screen.queryByText(/ms$/)).not.toBeInTheDocument();
  });

  it("renders down check with failure detail", () => {
    render(<CheckRow label="Soroban RPC" status="error" detail="Connection failed" latencyMs={0} />);
    expect(screen.getByText("Soroban RPC")).toBeInTheDocument();
    expect(screen.getByText("Connection failed")).toBeInTheDocument();
    expect(screen.getByText("Outage")).toBeInTheDocument();
  });

  it("renders without optional detail or latency (empty/minimal row)", () => {
    render(<CheckRow label="Dashboard" status="ok" />);
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Operational")).toBeInTheDocument();
    expect(screen.queryByText(/ms$/)).not.toBeInTheDocument();
  });
});
