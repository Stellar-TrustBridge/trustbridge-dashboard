import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";

import { SorobanOutboxDeadLetterPanel } from "@/components/SorobanOutboxDeadLetterPanel";

import { json, mockApi, offline, pending, withProviders } from "./support";

const DLQ = "GET /api/soroban/outbox/dlq";
const REPLAY = "POST /api/soroban/outbox/dlq/outbox-1/replay";
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

const deadLetters = json({
  count: 2,
  items: [
    {
      id: "outbox-1",
      action: "REGISTER",
      attempts: 5,
      lastError: "Soroban RPC timed out after 5 attempts",
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(1),
    },
    {
      id: "outbox-2",
      action: "UPDATE",
      attempts: 5,
      lastError: null,
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(26),
    },
  ],
});

const meta: Meta<typeof SorobanOutboxDeadLetterPanel> = {
  title: "Recovery/SorobanOutboxDeadLetterPanel",
  component: SorobanOutboxDeadLetterPanel,
  decorators: [withProviders],
};

export default meta;
type Story = StoryObj<typeof SorobanOutboxDeadLetterPanel>;

async function openDialog(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(
    await canvas.findByTestId("replay-soroban-outbox-outbox-1")
  );
  return canvas.findByRole("alertdialog");
}

async function confirmReplay(canvasElement: HTMLElement) {
  const dialog = await openDialog(canvasElement);
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Replay item" })
  );
  await waitFor(() =>
    expect(within(canvasElement).queryByRole("alertdialog")).toBeNull()
  );
}

export const Populated: Story = {
  beforeEach: mockApi({ [DLQ]: deadLetters }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("soroban-outbox-item-outbox-1");
    await canvas.findByTestId("soroban-outbox-item-outbox-2");
  },
};

export const Empty: Story = {
  beforeEach: mockApi({ [DLQ]: json({ items: [], count: 0 }) }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("No failed Soroban outbox items.");
  },
};

export const Loading: Story = {
  beforeEach: mockApi({ [DLQ]: pending }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Loading Soroban outbox items...");
  },
};

export const LoadError: Story = {
  beforeEach: mockApi({ [DLQ]: json({ error: "Forbidden" }, 403) }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Try refreshing");
  },
};

export const ConfirmReplay: Story = {
  beforeEach: mockApi({ [DLQ]: deadLetters }),
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog).toHaveTextContent("outbox-1");
    // Focus starts on the safe choice.
    await expect(
      within(dialog).getByRole("button", { name: "Cancel" })
    ).toHaveFocus();
  },
};

export const ReplaySucceeded: Story = {
  beforeEach: mockApi({
    [DLQ]: deadLetters,
    [REPLAY]: json({ item: { id: "outbox-1", status: "COMPLETED" } }),
  }),
  play: async ({ canvasElement }) => {
    await confirmReplay(canvasElement);
    await expect(
      await within(canvasElement).findByRole("status")
    ).toHaveTextContent("Replay completed for outbox-1.");
  },
};

export const ReplayForbidden: Story = {
  beforeEach: mockApi({
    [DLQ]: deadLetters,
    [REPLAY]: json({ error: "Forbidden" }, 403),
  }),
  play: async ({ canvasElement }) => {
    await confirmReplay(canvasElement);
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Forbidden"
    );
    // The item is still there and can be tried again.
    await expect(
      canvas.getByTestId("replay-soroban-outbox-outbox-1")
    ).toBeEnabled();
  },
};

export const ReplayNetworkError: Story = {
  beforeEach: mockApi({ [DLQ]: deadLetters, [REPLAY]: offline }),
  play: async ({ canvasElement }) => {
    await confirmReplay(canvasElement);
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Check your connection and try again.");
  },
};
