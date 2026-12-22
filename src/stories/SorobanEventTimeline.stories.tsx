import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { SorobanEventTimeline } from "@/components/SorobanEventTimeline";
import type { SorobanEventRow } from "@/types";

const makeEvent = (i: number): SorobanEventRow => ({
  id: `evt-${i}`,
  type: i % 3 === 0 ? "diagnostic" : i % 2 === 0 ? "system" : "contract",
  ledger: 100000 + i,
  ledgerClosedAt: new Date(Date.UTC(2026, 0, 1, 0, i % 60, 0)).toISOString(),
  contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
  topic: [`topic-${i}`, i % 2 === 0 ? "sync" : "register"],
  value: JSON.stringify({ index: i }),
  txHash: `tx-${i}`,
});

const typicalEvents: SorobanEventRow[] = [
  {
    id: "evt-1",
    type: "contract",
    ledger: 123456,
    ledgerClosedAt: "2026-01-03T12:00:00.000Z",
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    topic: ["registration", "new"],
    value: JSON.stringify({ user: "alice" }),
    txHash: "tx-1",
  },
  {
    id: "evt-2",
    type: "system",
    ledger: 123455,
    ledgerClosedAt: "2026-01-03T11:59:00.000Z",
    contractId: "CBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
    topic: ["heartbeat"],
    value: "ok",
    txHash: "tx-2",
  },
  {
    id: "evt-3",
    type: "diagnostic",
    ledger: 123454,
    ledgerClosedAt: "2026-01-03T11:58:00.000Z",
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    topic: [],
    value: "null",
    txHash: "tx-3",
  },
];

const largeEvents: SorobanEventRow[] = Array.from({ length: 200 }, (_, i) => makeEvent(i));

const meta: Meta<typeof SorobanEventTimeline> = {
  title: "Charts/SorobanEventTimeline",
  component: SorobanEventTimeline,
};

export default meta;
type Story = StoryObj<typeof SorobanEventTimeline>;

export const Empty: Story = {
  args: { events: [], errors: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("soroban-events-zero-empty")).toBeInTheDocument();
  },
};

export const Typical: Story = {
  args: { events: typicalEvents, errors: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("table")).toBeInTheDocument();
    await expect(canvas.getByText("Soroban contract events, newest ledger first.")).toBeInTheDocument();
    await expect(canvas.getAllByRole("row").length).toBeGreaterThan(1);
  },
};

export const VeryLargeDataset: Story = {
  args: { events: largeEvents, errors: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("table")).toBeInTheDocument();
    // header row + 200 data rows
    await expect(canvas.getAllByRole("row")).toHaveLength(201);
  },
};
