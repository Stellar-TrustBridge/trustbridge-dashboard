import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";

import { StaleDataBanner, type StalenessSummary } from "@/components/StaleDataBanner";

const fresh: StalenessSummary = {
  stale: false,
  staleCount: 0,
  totalCount: 12,
  stalePercent: 0,
  warning: "",
  allowExport: true,
  neverCheckedCount: 0,
  oldestCheckedAt: "2026-01-01T11:55:00.000Z",
  thresholdHours: 24,
};

const staleWarning: StalenessSummary = {
  stale: true,
  staleCount: 2,
  totalCount: 12,
  stalePercent: 17,
  warning:
    "2 of 12 contributors (17%) have not been verified in the last 24 hour(s). Stale data may cause payout failures. Run \"Re-check all\" to refresh from Horizon.",
  allowExport: false,
  neverCheckedCount: 0,
  oldestCheckedAt: "2025-12-30T08:00:00.000Z",
  thresholdHours: 24,
};

const staleCritical: StalenessSummary = {
  stale: true,
  staleCount: 7,
  totalCount: 12,
  stalePercent: 58,
  warning:
    "7 of 12 contributors (58%) have not been verified in the last 24 hour(s) (2 have never been verified). Stale data may cause payout failures. Run \"Re-check all\" to refresh from Horizon.",
  allowExport: false,
  neverCheckedCount: 2,
  oldestCheckedAt: null,
  thresholdHours: 24,
};

const meta: Meta<typeof StaleDataBanner> = {
  title: "Status/StaleDataBanner",
  component: StaleDataBanner,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    onRecheckAll: fn(),
    isRecheckRunning: false,
  },
};

export default meta;
type Story = StoryObj<typeof StaleDataBanner>;

export const FreshData: Story = {
  args: { staleness: fresh },
  play: async ({ canvasElement }) => {
    // Fresh data renders nothing (banner hidden) — happy path is "no stale warning".
    expect(canvasElement.querySelector('[data-testid="stale-data-banner"]')).toBeNull();
  },
};

export const StaleWarning: Story = {
  args: { staleness: staleWarning },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("stale-data-banner")).toHaveAttribute("role", "alert");
    await expect(canvas.getByText("Stale data")).toBeInTheDocument();
    await expect(canvas.getByText(/2 of 12 contributors/)).toBeInTheDocument();
  },
};

export const StaleCriticalNeverVerified: Story = {
  args: { staleness: staleCritical },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Stale data — critical")).toBeInTheDocument();
    await expect(canvas.getByText(/never been verified/)).toBeInTheDocument();
  },
};

export const RecheckAction: Story = {
  args: { staleness: staleWarning, onRecheckAll: fn() },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId("stale-banner-recheck");
    await userEvent.click(button);
    await expect(args.onRecheckAll).toHaveBeenCalledTimes(1);
  },
};

export const RecheckRunning: Story = {
  args: { staleness: staleCritical, isRecheckRunning: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByTestId("stale-banner-recheck");
    await expect(button).toBeDisabled();
    await expect(button).toHaveTextContent("Refreshing…");
  },
};
