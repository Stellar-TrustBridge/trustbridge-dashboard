import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { HorizonLatencyChart } from "@/components/HorizonLatencyChart";

const meta: Meta<typeof HorizonLatencyChart> = {
  title: "Charts/HorizonLatencyChart",
  component: HorizonLatencyChart,
};

export default meta;
type Story = StoryObj<typeof HorizonLatencyChart>;

export const Empty: Story = {
  args: { stats: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("horizon-latency-empty")).toBeInTheDocument();
  },
};

export const Typical: Story = {
  args: {
    stats: { averageMs: 420, p50Ms: 380, p95Ms: 910, sampleCount: 24 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("horizon-latency-sr-summary")).toHaveTextContent(
      /24 samples/i
    );
    await expect(
      canvas.getByLabelText("Horizon API latency statistics")
    ).toBeInTheDocument();
  },
};

export const VeryLargeDataset: Story = {
  args: {
    stats: { averageMs: 1280, p50Ms: 980, p95Ms: 5400, sampleCount: 25000 },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("25000")).toBeInTheDocument();
    await expect(canvas.getByTestId("horizon-latency-sr-summary")).toHaveTextContent(
      /25000 samples/i
    );
  },
};
