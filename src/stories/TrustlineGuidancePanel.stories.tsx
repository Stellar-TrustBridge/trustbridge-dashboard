import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";

import {
  ONBOARDING_STEPS,
  TrustlineGuidancePanel,
} from "@/components/TrustlineGuidancePanel";
import {
  LOBSTR_TRUSTLINE_URL,
  STELLAR_LAB_TRUSTLINE_URL,
  XBULL_TRUSTLINE_URL,
} from "@/lib/constants";

const meta: Meta<typeof TrustlineGuidancePanel> = {
  title: "Onboarding/TrustlineGuidancePanel",
  component: TrustlineGuidancePanel,
  args: { checklistCompleted: {}, onToggleStep: fn() },
};

export default meta;
type Story = StoryObj<typeof TrustlineGuidancePanel>;

async function expectWalletLink(
  canvasElement: HTMLElement,
  wallet: string,
  url: string
) {
  const panel = within(canvasElement).getByRole("tabpanel", { name: wallet });
  await expect(
    within(panel).getByRole("link", { name: /^Add USDC trustline/ })
  ).toHaveAttribute("href", url);
}

export const NotStarted: Story = {
  play: async ({ args, canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("checkbox", { name: /^Step 1/ })
    );
    await expect(args.onToggleStep).toHaveBeenCalledWith("choose_wallet", true);
  },
};

export const InProgress: Story = {
  args: { checklistCompleted: { choose_wallet: true, fund_wallet: true } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("progressbar")
    ).toHaveAttribute("aria-valuenow", "50");
  },
};

export const Complete: Story = {
  args: {
    checklistCompleted: Object.fromEntries(
      ONBOARDING_STEPS.map((step) => [step.id, true])
    ),
  },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("4/4 complete");
  },
};

/** The panel's only loading state: a checklist save is in flight. */
export const Saving: Story = {
  args: { checklistCompleted: { choose_wallet: true }, isUpdating: true },
  play: async ({ canvasElement }) => {
    for (const box of within(canvasElement).getAllByRole("checkbox")) {
      await expect(box).toBeDisabled();
    }
  },
};

export const FreighterLinks: Story = {
  play: async ({ canvasElement }) => {
    await expectWalletLink(
      canvasElement,
      "Freighter",
      STELLAR_LAB_TRUSTLINE_URL
    );
  },
};

export const LobstrLinks: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("tab", { name: "LOBSTR" })
    );
    await expectWalletLink(canvasElement, "LOBSTR", LOBSTR_TRUSTLINE_URL);
  },
};

export const XBullLinks: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("tab", { name: "xBull" })
    );
    await expectWalletLink(canvasElement, "xBull", XBULL_TRUSTLINE_URL);
  },
};

export const WalletTabsByKeyboard: Story = {
  play: async ({ canvasElement }) => {
    const tab = (name: string) =>
      within(canvasElement).getByRole("tab", { name });

    tab("Freighter").focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(tab("LOBSTR")).toHaveFocus();
    await userEvent.keyboard("{End}");
    await expect(tab("xBull")).toHaveFocus();
    await expect(tab("xBull")).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowRight}");
    await expect(tab("Freighter")).toHaveFocus();
  },
};
