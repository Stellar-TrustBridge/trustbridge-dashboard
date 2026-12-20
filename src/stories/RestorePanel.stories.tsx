import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { RestorePanel } from "@/components/RestorePanel";

import {
  TEST_ADDRESS,
  json,
  mockApi,
  offline,
  pending,
  withProviders,
} from "./support";

const DELETED = "GET /api/registrations/deleted";
const RESTORE = "POST /api/registrations/reg-1/restore";
const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

const registration = {
  id: "reg-1",
  stellarAddress: TEST_ADDRESS.a,
  deletedAt: hoursAgo(3),
  user: { githubUsername: "alice", githubAvatarUrl: null },
};

const deleted = json({
  registrations: [
    registration,
    {
      id: "reg-2",
      stellarAddress: TEST_ADDRESS.b,
      deletedAt: hoursAgo(50),
      user: { githubUsername: null, githubAvatarUrl: null },
    },
  ],
});

const meta: Meta<typeof RestorePanel> = {
  title: "Recovery/RestorePanel",
  component: RestorePanel,
  decorators: [withProviders],
};

export default meta;
type Story = StoryObj<typeof RestorePanel>;

async function openDialog(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(
    await canvas.findByRole("button", {
      name: `Restore registration for ${TEST_ADDRESS.a}`,
    })
  );
  return canvas.findByRole("alertdialog");
}

async function confirmRestore(canvasElement: HTMLElement) {
  const dialog = await openDialog(canvasElement);
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Restore registration" })
  );
}

export const Populated: Story = {
  beforeEach: mockApi({ [DELETED]: deleted }),
  play: async ({ canvasElement }) => {
    const list = await within(canvasElement).findByRole("list", {
      name: "Deleted registrations",
    });
    await expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  },
};

export const Empty: Story = {
  beforeEach: mockApi({ [DELETED]: json({ registrations: [] }) }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("No recently deleted registrations.");
  },
};

export const Loading: Story = {
  beforeEach: mockApi({ [DELETED]: pending }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Loading deleted registrations…");
  },
};

export const LoadError: Story = {
  beforeEach: mockApi({ [DELETED]: json({ error: "Forbidden" }, 403) }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Failed to load deleted registrations.");
  },
};

export const ConfirmRestore: Story = {
  beforeEach: mockApi({ [DELETED]: deleted }),
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog).toHaveTextContent(TEST_ADDRESS.a);
    await expect(
      within(dialog).getByRole("button", { name: "Cancel" })
    ).toHaveFocus();
  },
};

export const RestoreSucceeded: Story = {
  beforeEach: mockApi({
    [DELETED]: deleted,
    [RESTORE]: json({ success: true, registration }),
  }),
  play: async ({ canvasElement }) => {
    await confirmRestore(canvasElement);
    await within(canvasElement).findByText(
      "Registration restored successfully."
    );
  },
};

export const RestoreNotFound: Story = {
  beforeEach: mockApi({
    [DELETED]: deleted,
    [RESTORE]: json({ error: "Deleted registration not found" }, 404),
  }),
  play: async ({ canvasElement }) => {
    await confirmRestore(canvasElement);
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Deleted registration not found");
  },
};

export const RestoreNetworkError: Story = {
  beforeEach: mockApi({ [DELETED]: deleted, [RESTORE]: offline }),
  play: async ({ canvasElement }) => {
    await confirmRestore(canvasElement);
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Check your connection and try again.");
  },
};
