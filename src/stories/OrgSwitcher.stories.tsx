import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { OrgSwitcher } from "@/components/OrgSwitcher";

import {
  fakeSession,
  json,
  mockApi,
  offline,
  pending,
  withProviders,
} from "./support";

const SWITCH = "POST /api/auth/switch-org";

const maintainer = (availableOrgs: string[]) =>
  fakeSession({
    githubUsername: "octocat",
    isMaintainer: true,
    maintainerOrgId: "org-alpha",
    availableOrgs,
  });

const meta: Meta<typeof OrgSwitcher> = {
  title: "Navigation/OrgSwitcher",
  component: OrgSwitcher,
  decorators: [
    (Story) => (
      <div className="flex min-h-64 justify-end">
        <Story />
      </div>
    ),
    withProviders,
  ],
  parameters: {
    session: maintainer(["org-alpha", "org-beta", "org-gamma"]),
  },
  beforeEach: mockApi({}),
};

export default meta;
type Story = StoryObj<typeof OrgSwitcher>;

const trigger = (canvasElement: HTMLElement) =>
  within(canvasElement).getByTestId("org-switcher-trigger");

async function pickBeta(canvasElement: HTMLElement) {
  await userEvent.click(trigger(canvasElement));
  await userEvent.click(
    within(canvasElement).getByRole("menuitemradio", { name: "org-beta" })
  );
}

export const MultiOrg: Story = {
  play: async ({ canvasElement }) => {
    await expect(trigger(canvasElement)).toHaveTextContent("org-alpha");
  },
};

export const MultiOrgOpen: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(trigger(canvasElement));
    await expect(
      within(canvasElement).getByRole("menuitemradio", { name: "org-alpha" })
    ).toHaveAttribute("aria-checked", "true");
  },
};

/** Renders nothing: there is no other org to switch to. */
export const SingleOrg: Story = {
  parameters: { session: maintainer(["org-alpha"]) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("button")).toBeNull();
  },
};

export const Contributor: Story = {
  ...SingleOrg,
  parameters: { session: fakeSession() },
};

export const SignedOut: Story = {
  ...SingleOrg,
  parameters: { session: null },
};

export const Switching: Story = {
  beforeEach: mockApi({ [SWITCH]: pending }),
  play: async ({ canvasElement }) => {
    await pickBeta(canvasElement);
    await expect(trigger(canvasElement)).toBeDisabled();
  },
};

export const SwitchForbidden: Story = {
  beforeEach: mockApi({
    [SWITCH]: json({ error: "Org not available for this session" }, 403),
  }),
  play: async ({ canvasElement }) => {
    await pickBeta(canvasElement);
    await expect(
      await within(canvasElement).findByRole("alert")
    ).toHaveTextContent("Org not available for this session");
    await expect(trigger(canvasElement)).toHaveTextContent("org-alpha");
  },
};

export const SwitchNetworkError: Story = {
  beforeEach: mockApi({ [SWITCH]: offline }),
  play: async ({ canvasElement }) => {
    await pickBeta(canvasElement);
    await within(canvasElement).findByRole("alert");
    await expect(trigger(canvasElement)).toHaveTextContent("org-alpha");
  },
};

export const KeyboardOnly: Story = {
  play: async ({ canvasElement }) => {
    const item = (name: string) =>
      within(canvasElement).getByRole("menuitemradio", { name });

    await userEvent.tab();
    await expect(trigger(canvasElement)).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(item("org-alpha")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(item("org-beta")).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    await expect(item("org-gamma")).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect(within(canvasElement).queryByRole("menu")).toBeNull();
    await expect(trigger(canvasElement)).toHaveFocus();
  },
};
