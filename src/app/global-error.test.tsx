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

vi.mock("./globals.css", () => ({}));

import GlobalError from "./global-error";

describe("GlobalError", () => {
  beforeEach(() => {
    captureException.mockClear();
  });

  it("shows request id, accessible heading, and a focus target", async () => {
    const reset = vi.fn();
    const user = userEvent.setup();
    const error = Object.assign(new Error("Sensitive root failure"), {
      digest: "global_digest_9",
      stack: "Error: Sensitive root failure\n at root.ts:1:1",
    });

    render(<GlobalError error={error} reset={reset} />);

    const heading = screen.getByRole("heading", { name: "Something went wrong" });
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(screen.getByLabelText("Error reference ID: global_digest_9")).toHaveTextContent(
      "global_digest_9"
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("does not render stack or raw error message and reports to Sentry once", () => {
    const error = Object.assign(new Error("Sensitive root failure"), {
      digest: "global_digest_9",
      stack: "Error: Sensitive root failure\n at root.ts:1:1",
    });

    const { container } = render(<GlobalError error={error} reset={vi.fn()} />);

    expect(container).not.toHaveTextContent("Sensitive root failure");
    expect(container).not.toHaveTextContent("root.ts");
    expect(screen.getByText("A safe fallback message")).toBeInTheDocument();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ context: "root-layout-error-boundary" })
    );
  });
});
