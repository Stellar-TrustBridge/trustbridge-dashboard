import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { SnapshotDiffPanel } from "@/components/SnapshotDiffPanel";
import type { SnapshotRow } from "@/lib/snapshot-diff";

const oldRows: SnapshotRow[] = [
  { githubUsername: "alice", stellarAddress: "GAAAAAAA", readiness: "ready" },
  { githubUsername: "bob", stellarAddress: "GBBBBBBB", readiness: "ready" },
  { githubUsername: "carol", stellarAddress: "GCCCCCCC", readiness: "not_ready" },
];

const newRows: SnapshotRow[] = [
  { githubUsername: "alice", stellarAddress: "GAAAAAAA", readiness: "ready" },
  { githubUsername: "bob", stellarAddress: "GBBBBBB2", readiness: "ready" },
  { githubUsername: "dave", stellarAddress: "GDDDDDDD", readiness: "ready" },
];

const largeOld: SnapshotRow[] = Array.from({ length: 300 }, (_, i) => ({
  githubUsername: `user-${i}`,
  stellarAddress: `GOLD${String(i).padStart(4, "0")}`,
  readiness: i % 2 === 0 ? "ready" : "not_ready",
}));

const largeNew: SnapshotRow[] = Array.from({ length: 320 }, (_, i) => ({
  githubUsername: `user-${i + 20}`,
  stellarAddress: i % 15 === 0 ? `GNEW${String(i).padStart(4, "0")}` : `GOLD${String(i + 20).padStart(4, "0")}`,
  readiness: "ready",
}));

const meta: Meta<typeof SnapshotDiffPanel> = {
  title: "Charts/SnapshotDiffPanel",
  component: SnapshotDiffPanel,
};

export default meta;
type Story = StoryObj<typeof SnapshotDiffPanel>;

export const Empty: Story = {
  args: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("snapshot-diff-panel")).toBeInTheDocument();
    await expect(canvas.queryByTestId("snapshot-diff-table")).not.toBeInTheDocument();
  },
};

export const Typical: Story = {
  args: {
    initialOld: { fileName: "wave-1.csv", rows: oldRows },
    initialNew: { fileName: "wave-2.csv", rows: newRows },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByTestId("snapshot-diff-table");
    await expect(table).toBeInTheDocument();
    await expect(
      canvas.getByText("Snapshot diff rows: added, removed, address changed, and optionally unchanged contributors.")
    ).toBeInTheDocument();
    await expect(canvas.getByRole("columnheader", { name: "GitHub" })).toBeInTheDocument();
  },
};

export const VeryLargeDataset: Story = {
  args: {
    initialOld: { fileName: "wave-old-large.csv", rows: largeOld },
    initialNew: { fileName: "wave-new-large.csv", rows: largeNew },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("snapshot-diff-table")).toBeInTheDocument();
    await expect(canvas.getByText(/Old → New total/i)).toBeInTheDocument();
  },
};
