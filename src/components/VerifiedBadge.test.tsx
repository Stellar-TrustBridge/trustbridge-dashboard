import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { VerifiedBadge } from "@/components/VerifiedBadge";

describe("VerifiedBadge", () => {
  it("renders verified state with check icon and accessible label", () => {
    const { container } = render(<VerifiedBadge verified />);

    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(
      screen.getByTitle("On-chain verified: funded with an authorized trustline")
    ).toBeInTheDocument();

    const icon = container.querySelector("svg.lucide-badge-check");
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute("aria-hidden");
  });

  it("renders unverified state with alert icon", () => {
    const { container } = render(<VerifiedBadge verified={false} />);

    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(screen.getByTitle("Not yet verified on-chain")).toBeInTheDocument();

    const icon = container.querySelector("svg.lucide-shield-alert");
    expect(icon).toBeInTheDocument();
  });

  it("applies custom className", () => {
    render(<VerifiedBadge verified className="my-custom-class" />);

    const badge = screen.getByText("Verified").closest("[class]");
    expect(badge).toHaveClass("my-custom-class");
  });
});
