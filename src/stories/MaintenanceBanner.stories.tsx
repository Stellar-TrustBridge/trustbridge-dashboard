import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { MaintenanceBanner } from "@/components/MaintenanceBanner";

const meta: Meta<typeof MaintenanceBanner> = {
  title: "Status/MaintenanceBanner",
  component: MaintenanceBanner,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof MaintenanceBanner>;

export const ScheduledMaintenance: Story = {
  args: {
    enabled: true,
    message:
      "Scheduled maintenance: payouts will be paused on 2026-01-02 02:00 UTC. Reads remain available.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const banner = canvas.getByTestId("maintenance-banner");
    await expect(banner).toHaveAttribute("role", "status");
    await expect(banner).toHaveTextContent("Scheduled maintenance");
  },
};

export const ActiveMaintenance: Story = {
  args: {
    enabled: true,
    message:
      "Maintenance in progress. Read access still works, but changes are temporarily disabled.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("maintenance-banner")).toHaveTextContent(
      "Maintenance in progress",
    );
  },
};

export const Disabled: Story = {
  args: {
    enabled: false,
    message: "Should not render",
  },
  play: async ({ canvasElement }) => {
    expect(canvasElement.querySelector('[data-testid="maintenance-banner"]')).toBeNull();
  },
};
