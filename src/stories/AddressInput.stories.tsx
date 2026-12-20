import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { AddressInput } from "@/components/AddressInput";
import type { HorizonCheckResult } from "@/types";

import { TEST_ADDRESS, json, mockApi, offline, pending } from "./support";

const CHECK = "POST /api/check";

const checkResult = (overrides: Partial<HorizonCheckResult> = {}) =>
  json({
    schema_version: "1.0",
    funded: true,
    trustline: true,
    trustline_authorized: true,
    verified: true,
    xlm_balance: "10.0000000",
    spendable_xlm_balance: "8.5000000",
    usdc_balance: "0",
    errors: [],
    readiness: "ready",
    ...overrides,
  });

/** What Horizon validation returns for anything but a valid G-address. */
const invalidAddressResult = checkResult({
  funded: false,
  trustline: false,
  trustline_authorized: false,
  verified: false,
  xlm_balance: "0",
  spendable_xlm_balance: "0",
  errors: ["Invalid Stellar address format"],
  readiness: "not_ready",
});

const meta: Meta<typeof AddressInput> = {
  title: "Onboarding/AddressInput",
  component: AddressInput,
  args: { value: "" },
  // The component is controlled, so hold the value here to keep it typeable.
  render: function Controlled(args) {
    const [value, setValue] = useState(args.value);
    return <AddressInput {...args} value={value} onChange={setValue} />;
  },
};

export default meta;
type Story = StoryObj<typeof AddressInput>;

export const Empty: Story = {
  beforeEach: mockApi({}),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId("copy-address")).toBeDisabled();
  },
};

export const Valid: Story = {
  args: { value: TEST_ADDRESS.a },
  beforeEach: mockApi({ [CHECK]: checkResult() }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("img", { name: new RegExp(TEST_ADDRESS.a) });
    await canvas.findByTestId("readiness-badge-ready");
    await expect(canvas.getByTestId("copy-address")).toBeEnabled();
  },
};

/** Typed rather than pre-filled, to cover the debounce. */
export const TypedValid: Story = {
  beforeEach: mockApi({ [CHECK]: checkResult() }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId("stellar-address-input"));
    await userEvent.paste(TEST_ADDRESS.a);
    await canvas.findByTestId("readiness-badge-ready");
  },
};

export const ValidMissingTrustline: Story = {
  args: { value: TEST_ADDRESS.b },
  beforeEach: mockApi({
    [CHECK]: checkResult({
      trustline: false,
      trustline_authorized: false,
      verified: false,
      readiness: "not_ready",
    }),
  }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByTestId("next-action-copy")
    ).toHaveTextContent("Turn on USDC");
  },
};

export const Invalid: Story = {
  // One character short of valid.
  args: { value: TEST_ADDRESS.a.slice(0, -1) },
  beforeEach: mockApi({ [CHECK]: invalidAddressResult }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("address-invalid-hint");
    await canvas.findByTestId("address-check-result");
    await expect(canvas.queryByTestId("address-qr")).toBeNull();
    await expect(canvas.getByTestId("copy-address")).toBeDisabled();
  },
};

/** M-addresses are not supported: they get the same hint as any non-G value. */
export const Muxed: Story = {
  ...Invalid,
  args: { value: TEST_ADDRESS.muxed },
};

export const Loading: Story = {
  args: { value: TEST_ADDRESS.a },
  beforeEach: mockApi({ [CHECK]: pending }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Checking this address with Horizon…");
    await expect(canvas.getByTestId("stellar-address-input")).toHaveAttribute(
      "aria-busy",
      "true"
    );
  },
};

export const RateLimited: Story = {
  args: { value: TEST_ADDRESS.a },
  beforeEach: mockApi({ [CHECK]: json({ errors: [] }, 429) }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(
      "Too many requests. Please try again shortly.",
      {},
      { timeout: 5_000 }
    );
  },
};

export const NetworkError: Story = {
  args: { value: TEST_ADDRESS.a },
  beforeEach: mockApi({ [CHECK]: offline }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText(
      /check your connection and retry/i,
      {},
      { timeout: 5_000 }
    );
  },
};

export const Disabled: Story = {
  args: { value: TEST_ADDRESS.a, disabled: true },
  beforeEach: mockApi({ [CHECK]: checkResult() }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("address-check-result");
    await expect(canvas.getByTestId("stellar-address-input")).toBeDisabled();
  },
};
