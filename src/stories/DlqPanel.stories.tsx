import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { DlqPanel } from "@/components/DlqPanel";

import { json, mockApi, offline, pending, withProviders } from "./support";

const DLQ = "GET /api/contributors/queue/dlq";
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

/**
 * Read-only summary card: it links to `/dashboard/queue`, where the retry
 * confirm dialog lives, so it has no dialog state of its own.
 */
const meta: Meta<typeof DlqPanel> = {
  title: "Recovery/DlqPanel",
  component: DlqPanel,
  decorators: [withProviders],
};

export default meta;
type Story = StoryObj<typeof DlqPanel>;

export const Populated: Story = {
  beforeEach: mockApi({
    [DLQ]: json({
      count: 2,
      jobs: [
        {
          id: "job-1",
          type: "recheck.batch",
          error: `Horizon rate limit exceeded. ${"Retrying later. ".repeat(12)}`,
          attempts: 3,
          createdAt: hoursAgo(5),
          completedAt: hoursAgo(2),
        },
        // Optional fields missing, as older rows can be.
        {
          id: "job-2",
          type: null,
          error: null,
          attempts: 1,
          completedAt: null,
        },
      ],
    }),
  }),
  play: async ({ canvasElement }) => {
    const list = await within(canvasElement).findByTestId("dlq-job-list");
    await expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await expect(list).toHaveTextContent("recheck.batch");
  },
};

export const Empty: Story = {
  beforeEach: mockApi({ [DLQ]: json({ jobs: [], count: 0 }) }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("No failed jobs");
  },
};

export const Loading: Story = {
  beforeEach: mockApi({ [DLQ]: pending }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Loading failed jobs…");
  },
};

export const Forbidden: Story = {
  beforeEach: mockApi({ [DLQ]: json({ error: "Forbidden" }, 403) }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Failed to load failed jobs");
  },
};

export const NetworkError: Story = {
  beforeEach: mockApi({ [DLQ]: offline }),
  play: Forbidden.play,
};
