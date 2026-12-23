import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";

import { ProfilePrivacyPanel } from "@/components/ProfilePrivacyPanel";

import { fakeSession, json, mockApi, pending, withProviders } from "./support";

const meta: Meta<typeof ProfilePrivacyPanel> = {
  title: "Forms/ProfilePrivacyPanel",
  component: ProfilePrivacyPanel,
  decorators: [withProviders],
  parameters: {
    session: fakeSession({ githubUsername: "alice" }),
  },
};

export default meta;
type Story = StoryObj<typeof ProfilePrivacyPanel>;

export const EmptyPrivate: Story = {
  beforeEach: mockApi({
    "GET /api/profile": json({
      settings: { profilePublic: false, showStellarAddress: false },
    }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("toggle-profile-public")).toHaveTextContent("Make public");
    await expect(canvas.getByTestId("toggle-show-address")).toBeDisabled();
  },
};

export const ValidationError: Story = {
  beforeEach: mockApi({
    "GET /api/profile": json({
      settings: { profilePublic: true, showStellarAddress: false },
    }),
    "PATCH /api/profile": json({ error: "Forbidden" }, 403),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByTestId("toggle-show-address");
    await userEvent.click(toggle);
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("Failed to save. Please try again.");
  },
};

export const Submitting: Story = {
  beforeEach: mockApi({
    "GET /api/profile": json({
      settings: { profilePublic: false, showStellarAddress: false },
    }),
    "PATCH /api/profile": pending,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByTestId("toggle-profile-public");
    await userEvent.click(toggle);
    await waitFor(() => expect(canvas.getByTestId("toggle-profile-public")).toBeDisabled());
  },
};

export const SuccessPublic: Story = {
  beforeEach: mockApi({
    "GET /api/profile": json({
      settings: { profilePublic: true, showStellarAddress: false },
    }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("toggle-profile-public")).toHaveTextContent("Make private");
    await expect(canvas.getByRole("link", { name: /\/profile\/alice/ })).toHaveAttribute(
      "href",
      "/profile/alice",
    );
  },
};
