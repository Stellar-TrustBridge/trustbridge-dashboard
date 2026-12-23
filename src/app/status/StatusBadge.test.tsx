import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it("shows healthy status with visible text (not color only)", () => {
    render(<StatusBadge status="ok" />);
    expect(screen.getByText("Operational")).toBeInTheDocument();
  });

  it("shows degraded status with visible text", () => {
    render(<StatusBadge status="degraded" />);
    expect(screen.getByText("Degraded")).toBeInTheDocument();
  });

  it("shows down status with visible text", () => {
    render(<StatusBadge status="error" />);
    expect(screen.getByText("Outage")).toBeInTheDocument();
  });
});
