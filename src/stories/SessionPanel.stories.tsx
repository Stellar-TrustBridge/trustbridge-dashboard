import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { SessionPanel } from "@/components/SessionPanel";
import { SESSION_MAX_AGE_SECONDS, buildSessionInfo } from "@/lib/session-info";

import {
  fakeSession,
  json,
  mockApi,
  offline,
  pending,
  withProviders,
} from "./support";

const INFO = "GET /api/auth/session-info";

const sessionInfo = (() => {
  const iat = Math.floor(Date.now() / 1000) - 90 * 60;
  return json({
    session: buildSessionInfo({ iat, exp: iat + SESSION_MAX_AGE_SECONDS }),
  });
})();

/**
 * Only rendered for signed-in users, and the same for every role: it shows the
 * account name and this browser's token lifetime.
 */
const meta: Meta<typeof SessionPanel> = {
  title: "Navigation/SessionPanel",
  component: SessionPanel,
  decorators: [withProviders],
  parameters: { session: fakeSession() },
};

export default meta;
type Story = StoryObj<typeof SessionPanel>;

export const Contributor: Story = {
  beforeEach: mockApi({ [INFO]: sessionInfo }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByTestId("session-details")
    ).toHaveTextContent("29d 22h");
    await canvas.findByText("@alice");
  },
};

export const Maintainer: Story = {
  parameters: {
    session: fakeSession({
      githubUsername: "octocat",
      isMaintainer: true,
      maintainerOrgId: "org-alpha",
      availableOrgs: ["org-alpha"],
    }),
  },
  beforeEach: Contributor.beforeEach,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("session-details");
    await canvas.findByText("@octocat");
  },
};

export const Loading: Story = {
  beforeEach: mockApi({ [INFO]: pending }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("status")
    ).toHaveTextContent("Loading session details…");
  },
};

/** The session expired while the page was open. */
export const SessionExpired: Story = {
  beforeEach: mockApi({ [INFO]: json({ error: "Unauthorized" }, 401) }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Could not load session details.");
  },
};

export const NetworkError: Story = {
  beforeEach: mockApi({ [INFO]: offline }),
  play: SessionExpired.play,
};

export const KeyboardOnly: Story = {
  beforeEach: Contributor.beforeEach,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("session-details");
    await userEvent.tab();
    await expect(
      canvas.getByRole("link", { name: "your GitHub authorized OAuth apps" })
    ).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByTestId("sign-out")).toHaveFocus();
  },
};
