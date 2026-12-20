import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { NotificationBell } from "@/components/NotificationBell";

import {
  fakeSession,
  json,
  mockApi,
  offline,
  pending,
  withProviders,
} from "./support";

const LIST = "GET /api/notifications";

const notifications = json({
  unreadCount: 1,
  notifications: [
    {
      id: "n-1",
      type: "readiness",
      title: "Wallet ready",
      body: "Your wallet can now receive USDC payouts.",
      read: false,
      createdAt: "2026-01-15T10:30:00.000Z",
    },
    {
      id: "n-2",
      type: "wave",
      title: "Wave 5 opened",
      body: "Registration is open until Friday.",
      read: true,
      createdAt: "2026-01-14T09:00:00.000Z",
    },
  ],
});

const meta: Meta<typeof NotificationBell> = {
  title: "Navigation/NotificationBell",
  component: NotificationBell,
  decorators: [
    (Story) => (
      <div className="flex min-h-96 justify-end">
        <Story />
      </div>
    ),
    withProviders,
  ],
  parameters: { session: fakeSession() },
};

export default meta;
type Story = StoryObj<typeof NotificationBell>;

async function open(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByTestId("notification-bell-button"));
  return within(canvas.getByRole("dialog", { name: "Notifications" }));
}

export const SignedOut: Story = {
  parameters: { session: null },
  beforeEach: mockApi({}),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("button")).toBeNull();
  },
};

export const Unread: Story = {
  beforeEach: mockApi({ [LIST]: notifications }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("button", {
      name: "Notifications, 1 unread",
    });
    const popover = await open(canvasElement);
    await expect(popover.getAllByRole("listitem")).toHaveLength(2);
    await popover.findByRole("button", { name: 'Mark "Wallet ready" as read' });
  },
};

export const Empty: Story = {
  beforeEach: mockApi({ [LIST]: json({ notifications: [], unreadCount: 0 }) }),
  play: async ({ canvasElement }) => {
    const popover = await open(canvasElement);
    await popover.findByText("You are all caught up!");
  },
};

export const Loading: Story = {
  beforeEach: mockApi({ [LIST]: pending }),
  play: async ({ canvasElement }) => {
    const popover = await open(canvasElement);
    await popover.findByText("Loading notifications...");
  },
};

/** A failed load must not be reported as an empty inbox. */
export const LoadError: Story = {
  beforeEach: mockApi({ [LIST]: json({ error: "Unauthorized" }, 401) }),
  play: async ({ canvasElement }) => {
    const popover = await open(canvasElement);
    await popover.findByRole("alert");
    await expect(popover.queryByText("You are all caught up!")).toBeNull();
  },
};

export const NetworkError: Story = {
  beforeEach: mockApi({ [LIST]: offline }),
  play: LoadError.play,
};

export const KeyboardOnly: Story = {
  beforeEach: mockApi({ [LIST]: notifications }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bell = await canvas.findByRole("button", {
      name: "Notifications, 1 unread",
    });

    await userEvent.tab();
    await expect(bell).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    await expect(
      canvas.getByRole("button", { name: "Mark all notifications as read" })
    ).toHaveFocus();
    await userEvent.tab();
    await expect(
      canvas.getByRole("button", { name: 'Mark "Wallet ready" as read' })
    ).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(bell).toHaveFocus();
  },
};
