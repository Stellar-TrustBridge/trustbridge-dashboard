import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusIcon } from "./StatusIcon";

describe("StatusIcon", () => {
  it("provides a text alternative for healthy status", () => {
    render(<StatusIcon status="ok" />);
    expect(screen.getByLabelText("Operational")).toBeInTheDocument();
  });

  it("provides a text alternative for degraded status", () => {
    render(<StatusIcon status="degraded" />);
    expect(screen.getByLabelText("Degraded")).toBeInTheDocument();
  });

  it("provides a text alternative for down status", () => {
    render(<StatusIcon status="error" />);
    expect(screen.getByLabelText("Outage")).toBeInTheDocument();
  });
});
