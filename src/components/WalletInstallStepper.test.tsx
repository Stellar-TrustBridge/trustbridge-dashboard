/**
 * Unit tests for WalletInstallStepper (issue #997).
 *
 * The component's "steps" are its wallet guide panels (Freighter, LOBSTR,
 * xBull) navigated through a tablist, so the issue's requested coverage maps
 * onto that model as follows:
 *
 *   - "the first step renders on mount" — the Freighter panel and its first
 *     numbered setup step are visible on the initial render.
 *   - "next/back move between steps and stop at the ends" — arrow keys move
 *     the selection forward/backward between wallets; the tablist has
 *     exactly three steps and navigation wraps at the ends (the component's
 *     documented tab pattern) rather than moving past the last step.
 *   - external install links open with rel="noopener noreferrer" — every anchor that
 *     opens a new tab (install links and the trustline deep-link CTA)
 *     tab) carries rel="noopener noreferrer".
 *   - "keyboard focus moves to the step heading when the step changes" —
 *     keyboard navigation moves DOM focus onto the newly selected tab.
 */

import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import { WalletInstallStepper } from "@/components/WalletInstallStepper";

const WALLET_IDS = ["freighter", "lobstr", "xbull"] as const;

function getTab(name: RegExp): HTMLElement {
  return screen.getByRole("tab", { name });
}

function getPanel(id: string): HTMLElement {
  return screen.getByTestId(`wallet-panel-${id}`);
}

describe("WalletInstallStepper", () => {
  it("renders the first wallet step (Freighter) on mount", () => {
    render(<WalletInstallStepper />);

    const freighterTab = getTab(/freighter/i);
    expect(freighterTab).toHaveAttribute("aria-selected", "true");

    const panel = getPanel("freighter");
    expect(panel).not.toHaveAttribute("hidden");

    // The first numbered setup step of the active guide is present.
    const stepList = screen.getByRole("list", {
      name: "Freighter setup steps",
    });
    const firstStep = within(stepList).getAllByRole("listitem")[0];
    expect(firstStep).toHaveTextContent("Install Freighter");

    // The other wallet steps stay hidden until selected.
    expect(getPanel("lobstr")).toHaveAttribute("hidden");
    expect(getPanel("xbull")).toHaveAttribute("hidden");
  });

  it("moves forward and backward between steps with the arrow keys", () => {
    render(<WalletInstallStepper />);

    const freighterTab = getTab(/freighter/i);
    fireEvent.keyDown(freighterTab, { key: "ArrowRight" });
    expect(getTab(/lobstr/i)).toHaveAttribute("aria-selected", "true");
    expect(getPanel("lobstr")).not.toHaveAttribute("hidden");

    const lobstrTab = getTab(/lobstr/i);
    fireEvent.keyDown(lobstrTab, { key: "ArrowRight" });
    expect(getTab(/xbull/i)).toHaveAttribute("aria-selected", "true");
    expect(getPanel("xbull")).not.toHaveAttribute("hidden");

    fireEvent.keyDown(getTab(/xbull/i), { key: "ArrowLeft" });
    expect(getTab(/lobstr/i)).toHaveAttribute("aria-selected", "true");
    expect(getPanel("freighter")).toHaveAttribute("hidden");
  });

  it("has exactly three steps and stops at the ends by wrapping, never moving past the last step", () => {
    render(<WalletInstallStepper />);

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs.map((tab) => tab.getAttribute("id"))).toEqual(
      WALLET_IDS.map((id) => `wallet-tab-${id}`)
    );

    // From the last step, "next" wraps back to the first step — it never
    // produces a fourth, out-of-range step.
    fireEvent.keyDown(getTab(/xbull/i), { key: "End" });
    fireEvent.keyDown(getTab(/xbull/i), { key: "ArrowRight" });
    expect(getTab(/freighter/i)).toHaveAttribute("aria-selected", "true");

    // From the first step, "back" wraps forward to the last step.
    fireEvent.keyDown(getTab(/freighter/i), { key: "Home" });
    fireEvent.keyDown(getTab(/freighter/i), { key: "ArrowLeft" });
    expect(getTab(/xbull/i)).toHaveAttribute("aria-selected", "true");
  });

  it("clicking a step tab shows that step's guide", () => {
    render(<WalletInstallStepper />);

    fireEvent.click(getTab(/lobstr/i));
    expect(getPanel("lobstr")).not.toHaveAttribute("hidden");
    expect(within(getPanel("lobstr")).getByText(/Install LOBSTR/i)).toBeTruthy();
  });

  it('opens every external install link with rel="noopener noreferrer"', () => {
    render(<WalletInstallStepper />);

    const externalAnchors = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("target") === "_blank");

    // Install links ("Also available at"), the store links inside the first
    // step's copy, and the trustline deep-link CTA all open a new tab.
    expect(externalAnchors.length).toBeGreaterThan(0);

    externalAnchors.forEach((link) => {
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    });

    // Spot-check the concrete install links surfaced by the active guide.
    const installLinkLabels = [
      "freighter.app",
      "Chrome extension",
      "Firefox add-on",
    ];
    installLinkLabels.forEach((label) => {
      const link = screen.getByRole("link", { name: label });
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    });
  });

  it("moves keyboard focus to the newly selected step heading when the step changes", () => {
    render(<WalletInstallStepper />);

    const freighterTab = getTab(/freighter/i);
    freighterTab.focus();
    expect(freighterTab).toHaveFocus();

    fireEvent.keyDown(freighterTab, { key: "ArrowRight" });

    const lobstrTab = getTab(/lobstr/i);
    expect(lobstrTab).toHaveAttribute("aria-selected", "true");
    // Focus follows the selection instead of being stranded on the
    // now-inactive tab (which carries tabIndex={-1}).
    expect(lobstrTab).toHaveFocus();
    expect(freighterTab).not.toHaveFocus();

    fireEvent.keyDown(lobstrTab, { key: "ArrowLeft" });
    expect(getTab(/freighter/i)).toHaveFocus();
  });
});
