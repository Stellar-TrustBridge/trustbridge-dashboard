import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { SlaCountdown } from "@/components/SlaCountdown";

const FIXED_NOW = new Date("2026-01-01T12:00:00.000Z");

function freezeNow() {
  const RealDate = Date;
  // Freeze Date.now() / new Date() for stable, reviewable countdowns.
  class FrozenDate extends RealDate {
    constructor(...args: ConstructorParameters<typeof Date>) {
      if (args.length === 0) {
        super(FIXED_NOW.getTime());
      } else {
        // @ts-expect-error - forwarding ctor args
        super(...args);
      }
    }
    static now() {
      return FIXED_NOW.getTime();
    }
  }
  // @ts-expect-error - test clock override
  globalThis.Date = FrozenDate;
  return () => {
    globalThis.Date = RealDate;
  };
}

const meta: Meta<typeof SlaCountdown> = {
  title: "Status/SlaCountdown",
  component: SlaCountdown,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof SlaCountdown>;

export const OnTrack: Story = {
  args: {
    readiness: "low_reserve",
    lastCheckedAt: new Date("2026-01-01T02:00:00.000Z"), // 14h left
    slaHours: 24,
  },
  beforeEach: () => freezeNow(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("14h 0m")).toBeInTheDocument();
  },
};

export const NearBreach: Story = {
  args: {
    readiness: "low_reserve",
    lastCheckedAt: new Date("2025-12-31T14:30:00.000Z"), // 2h30m left (<6h urgent)
    slaHours: 24,
  },
  beforeEach: () => freezeNow(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("2h 30m")).toBeInTheDocument();
  },
};

export const Breached: Story = {
  args: {
    readiness: "not_ready",
    lastCheckedAt: new Date("2025-12-30T10:00:00.000Z"), // expired
    slaHours: 24,
  },
  beforeEach: () => freezeNow(),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("SLA expired")).toBeInTheDocument();
  },
};

export const Ready: Story = {
  args: {
    readiness: "ready",
    lastCheckedAt: new Date("2025-12-31T10:00:00.000Z"),
    slaHours: 24,
  },
  beforeEach: () => freezeNow(),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Ready")).toBeInTheDocument();
  },
};

export const NeverChecked: Story = {
  args: {
    readiness: "not_ready",
    lastCheckedAt: null,
    slaHours: 24,
  },
  beforeEach: () => freezeNow(),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Never checked")).toBeInTheDocument();
  },
};
