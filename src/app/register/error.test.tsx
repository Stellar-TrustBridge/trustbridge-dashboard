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

import RegisterError from "./error";

describe("RegisterError", () => {
  beforeEach(() => {
    captureException.mockClear();
  });

  it("shows request id, accessible heading, and a focus target", async () => {
    const reset = vi.fn();
    const user = userEvent.setup();
    const error = Object.assign(new Error("Secret token leak"), {
      digest: "reg_digest_1",
      stack: "Error: Secret token leak\n at private.ts:9:1",
    });

    render(<RegisterError error={error} reset={reset} />);

    expect(
      screen.getByRole("heading", { name: "Failed to load registration" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("error-boundary-fallback")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByLabelText("Error reference ID: reg_digest_1")).toHaveTextContent(
      "reg_digest_1"
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("does not render stack or raw error message and reports to Sentry once", () => {
    const error = Object.assign(new Error("Secret token leak"), {
      digest: "reg_digest_1",
      stack: "Error: Secret token leak\n at private.ts:9:1",
    });

    const { container } = render(<RegisterError error={error} reset={vi.fn()} />);

    expect(container).not.toHaveTextContent("Secret token leak");
    expect(container).not.toHaveTextContent("private.ts");
    expect(screen.getByText("A safe fallback message")).toBeInTheDocument();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ component: "Failed to load registration" })
    );
  });
});
