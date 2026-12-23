import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ContributorPager } from "@/components/ContributorPager";

describe("ContributorPager", () => {
  const baseProps = {
    pageIndex: 1,
    total: 100,
    pageSize: 25,
    hasMore: true,
    hasPrev: true,
    isLoading: false,
    onNext: vi.fn(),
    onPrev: vi.fn(),
  };

  it("disables previous on the first page and next on the last page", () => {
    const { rerender } = render(
      <ContributorPager
        {...baseProps}
        pageIndex={0}
        hasPrev={false}
        hasMore={true}
      />
    );

    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();

    rerender(
      <ContributorPager
        {...baseProps}
        pageIndex={3}
        hasPrev={true}
        hasMore={false}
      />
    );

    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("calls next/previous handlers once when clicked", () => {
    const onNext = vi.fn();
    const onPrev = vi.fn();

    render(
      <ContributorPager
        {...baseProps}
        onNext={onNext}
        onPrev={onPrev}
        hasPrev={true}
        hasMore={true}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrev).toHaveBeenCalledTimes(1);
  });

  it("shows the spinner and disables both buttons when loading", () => {
    const { container } = render(
      <ContributorPager
        {...baseProps}
        isLoading={true}
        hasPrev={true}
        hasMore={true}
      />
    );

    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();

    const spinners = container.querySelectorAll("svg.animate-spin");
    expect(spinners.length).toBeGreaterThan(0);
  });

  it("buttons have accessible names", () => {
    render(<ContributorPager {...baseProps} />);

    expect(
      screen.getByRole("button", { name: "Previous page" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Next page" })
    ).toBeInTheDocument();
  });
});
