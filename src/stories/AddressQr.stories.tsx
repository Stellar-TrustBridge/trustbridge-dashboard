import QRCode from "qrcode";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, within } from "@storybook/test";

import { AddressQr } from "@/components/AddressQr";

import { TEST_ADDRESS } from "./support";

/** Swap the QR encoder so the otherwise instant states can be seen. */
function mockEncoder(toDataURL: () => Promise<string>) {
  return () => {
    const original = QRCode.toDataURL;
    Object.assign(QRCode, { toDataURL });
    return () => {
      Object.assign(QRCode, { toDataURL: original });
    };
  };
}

const meta: Meta<typeof AddressQr> = {
  title: "Onboarding/AddressQr",
  component: AddressQr,
  args: { address: TEST_ADDRESS.a },
};

export default meta;
type Story = StoryObj<typeof AddressQr>;

export const Valid: Story = {
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("img", {
      name: `QR code for Stellar address ${TEST_ADDRESS.a}`,
    });
  },
};

/** Renders nothing by design: a QR for a bad address could lose a payout. */
export const Invalid: Story = {
  args: { address: TEST_ADDRESS.a.slice(0, -1) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("figure, p")).toBeNull();
  },
};

/** M-addresses are not supported, so this also renders nothing. */
export const Muxed: Story = {
  ...Invalid,
  args: { address: TEST_ADDRESS.muxed },
};

export const Loading: Story = {
  beforeEach: mockEncoder(() => new Promise(() => {})),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByTestId("address-qr-loading");
  },
};

export const EncodingFailed: Story = {
  beforeEach: mockEncoder(() => Promise.reject(new Error("encode failed"))),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByTestId("address-qr-error");
  },
};
