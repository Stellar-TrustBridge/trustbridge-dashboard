import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { Header } from "@/components/Header";
import { I18nProvider } from "@/lib/i18n-context";

import { fakeSession, json, mockApi, withProviders } from "./support";

const maintainer = (availableOrgs: string[]) =>
  fakeSession({
    githubUsername: "octocat",
    isMaintainer: true,
    maintainerOrgId: "org-alpha",
    availableOrgs,
  });

const meta: Meta<typeof Header> = {
  title: "Navigation/Header",
  component: Header,
  decorators: [
    (Story) => (
      <I18nProvider>
        <Story />
      </I18nProvider>
    ),
    withProviders,
  ],
  parameters: { layout: "fullscreen" },
  beforeEach: mockApi({
    "GET /api/notifications": json({ notifications: [], unreadCount: 0 }),
  }),
};

export default meta;
type Story = StoryObj<typeof Header>;

/** Links and buttons of the desktop navigation, in tab order. */
const navItems = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.querySelectorAll<HTMLElement>(
      'nav[aria-label="Main"] :is(a, button)'
    )
  );

const navLabels = (canvasElement: HTMLElement) =>
  navItems(canvasElement).map((element) => element.textContent);

export const SignedOut: Story = {
  play: async ({ canvasElement }) => {
    await expect(navLabels(canvasElement)).toEqual(["Home", "Register"]);
    await within(canvasElement).findByRole("button", {
      name: "Sign in with GitHub",
    });
  },
};

export const Contributor: Story = {
  parameters: { session: fakeSession() },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(navLabels(canvasElement)).toEqual(["Home", "Register"]);
    await canvas.findByTestId("notification-bell-button");
    await expect(canvas.queryByTestId("org-switcher-trigger")).toBeNull();
  },
};

const MAINTAINER_LINKS = [
  "Home",
  "Register",
  "Dashboard",
  "Failed jobs",
  "Settings",
];

export const SingleOrgMaintainer: Story = {
  parameters: { session: maintainer(["org-alpha"]) },
  play: async ({ canvasElement }) => {
    await expect(navLabels(canvasElement)).toEqual(MAINTAINER_LINKS);
    await expect(
      within(canvasElement).queryByTestId("org-switcher-trigger")
    ).toBeNull();
  },
};

export const MultiOrgMaintainer: Story = {
  parameters: { session: maintainer(["org-alpha", "org-beta"]) },
  play: async ({ canvasElement }) => {
    await expect(navLabels(canvasElement)).toEqual(MAINTAINER_LINKS);
    await expect(
      within(canvasElement).getByTestId("org-switcher-trigger")
    ).toHaveTextContent("org-alpha");
  },
};

/** Tab from the logo through the desktop navigation, in visual order. */
export const KeyboardOnly: Story = {
  ...SingleOrgMaintainer,
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(
      within(canvasElement).getByRole("link", { name: "TB TrustBridge" })
    ).toHaveFocus();
    for (const item of navItems(canvasElement)) {
      await userEvent.tab();
      await expect(item).toHaveFocus();
    }
  },
};

/**
 * The drawer traps focus while open and gives it back on Escape. It ends open
 * so the checks scan it. Needs a viewport below `md`.
 */
export const MobileDrawerKeyboard: Story = {
  ...SingleOrgMaintainer,
  parameters: {
    ...SingleOrgMaintainer.parameters,
    viewport: { defaultViewport: "mobile1" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const opener = canvas.getByRole("button", {
      name: "Open navigation menu",
      hidden: true,
    });
    opener.focus();
    await userEvent.keyboard("{Enter}");

    const drawer = within(canvas.getByTestId("mobile-nav-drawer"));
    const close = drawer.getByLabelText("Close navigation menu");
    await expect(close).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(drawer.getByText("Sign out")).toHaveFocus();
    await userEvent.tab();
    await expect(close).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect(canvas.queryByTestId("mobile-nav-drawer")).toBeNull();
    await expect(opener).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await canvas.findByTestId("mobile-nav-drawer");
  },
};
