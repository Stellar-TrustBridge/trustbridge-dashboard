import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { captureException } = vi.hoisted(() => ({
  captureException: vi.fn(),
}));

vi.mock("@/lib/sentry", () => ({
  captureException,
}));

vi.mock("@/lib/error-handling", () => ({
  classifyError: () => ({
    type: "unknown",
    message: "A safe fallback message",
    recoverable: true,
  }),
  globalErrorLogger: { log: vi.fn() },
}));

import DashboardError from "./error";

describe("DashboardError", () => {
  beforeEach(() => {
    captureException.mockClear();
  });

  it("shows request id, accessible heading, and a focus target", async () => {
    const reset = vi.fn();
    const user = userEvent.setup();
    const error = Object.assign(new Error("Sensitive DB stack"), {
      digest: "req_123",
      stack: "Error: Sensitive DB stack\n at secret.ts:1:1",
    });

    render(<DashboardError error={error} reset={reset} />);

    expect(
      screen.getByRole("heading", { name: "Failed to load the maintainer dashboard" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("error-boundary-fallback")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText("Reference ID:")).toBeInTheDocument();
    expect(screen.getByLabelText("Error reference ID: req_123")).toHaveTextContent("req_123");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("does not render stack or raw error message and reports to Sentry once", () => {
    const error = Object.assign(new Error("Sensitive DB stack"), {
      digest: "req_123",
      stack: "Error: Sensitive DB stack\n at secret.ts:1:1",
    });

    const { container } = render(<DashboardError error={error} reset={vi.fn()} />);

    expect(container).not.toHaveTextContent("Sensitive DB stack");
    expect(container).not.toHaveTextContent("secret.ts");
    expect(screen.getByText("A safe fallback message")).toBeInTheDocument();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ component: "Failed to load the maintainer dashboard" })
    );
  });
});
