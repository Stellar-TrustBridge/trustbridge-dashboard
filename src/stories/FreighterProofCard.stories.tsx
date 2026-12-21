import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { FreighterProofCard } from "@/components/FreighterProofCard";
import { buildWalletProofInfo } from "@/lib/registration-insights";

import { TEST_ADDRESS } from "./support";

/** Stand in for the browser extension, which stories never install. */
function mockFreighter(signMessage: () => Promise<unknown>) {
  return () => {
    window.freighterApi = { signMessage };
    return () => {
      delete window.freighterApi;
    };
  };
}

/** Storybook's own page may not be allowed to write to the clipboard. */
function mockClipboard(writeText: () => Promise<void>) {
  return () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    return () => {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    };
  };
}

const meta: Meta<typeof FreighterProofCard> = {
  title: "Onboarding/FreighterProofCard",
  component: FreighterProofCard,
  args: {
    proof: buildWalletProofInfo(TEST_ADDRESS.a, "alice"),
    addressReady: true,
  },
};

export default meta;
type Story = StoryObj<typeof FreighterProofCard>;

export const NotDetected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByTestId("freighter-detection-status")
    ).toHaveTextContent("Freighter is not detected");
    await expect(canvas.queryByTestId("sign-challenge")).toBeNull();
  },
};

export const Detected: Story = {
  beforeEach: mockFreighter(async () => "signed"),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByTestId("sign-challenge")
    ).toBeEnabled();
  },
};

/** No usable address yet: empty, invalid and muxed input all look like this. */
export const AddressNotReady: Story = {
  args: { proof: buildWalletProofInfo(null, "alice"), addressReady: false },
  beforeEach: Detected.beforeEach,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("sign-challenge")).toBeDisabled();
    await expect(canvas.getByTestId("copy-challenge")).toBeDisabled();
  },
};

async function sign(canvasElement: HTMLElement) {
  await userEvent.click(
    await within(canvasElement).findByTestId("sign-challenge")
  );
}

export const Signing: Story = {
  beforeEach: mockFreighter(() => new Promise(() => {})),
  play: async ({ canvasElement }) => {
    await sign(canvasElement);
    await within(canvasElement).findByRole("button", { name: "Signing..." });
  },
};

export const Signed: Story = {
  beforeEach: Detected.beforeEach,
  play: async ({ canvasElement }) => {
    await sign(canvasElement);
    await within(canvasElement).findByRole("button", {
      name: "Challenge signed",
    });
  },
};

export const SignatureRejected: Story = {
  beforeEach: mockFreighter(() => Promise.reject(new Error("User declined"))),
  play: async ({ canvasElement }) => {
    await sign(canvasElement);
    await within(canvasElement).findByTestId("freighter-sign-error");
  },
};

export const CopyFailed: Story = {
  beforeEach: mockClipboard(() => Promise.reject(new Error("denied"))),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("copy-challenge"));
    await canvas.findByTestId("freighter-copy-error");
  },
};
