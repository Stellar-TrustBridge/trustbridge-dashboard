import type { Meta, StoryObj } from "@storybook/react";
import { expect, fn, userEvent, within } from "@storybook/test";

import { ErrorFallback } from "@/components/ErrorFallback";

const meta: Meta<typeof ErrorFallback> = {
  title: "Status/ErrorFallback",
  component: ErrorFallback,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    reset: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof ErrorFallback>;

export const WithRequestId: Story = {
  args: {
    error: Object.assign(new Error("Boom"), { digest: "digest_ignored" }),
    reset: fn(),
    title: "Something went wrong",
    requestId: "req_123abc",
  },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    await expect(canvas.getByLabelText("Error reference ID: req_123abc")).toHaveTextContent("req_123abc");
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await expect(args.reset).toHaveBeenCalledTimes(1);
  },
};

export const WithDigestFallback: Story = {
  args: {
    error: Object.assign(new Error("Server failed"), { digest: "next_digest_42" }),
    reset: fn(),
    title: "Dashboard error",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText("Error reference ID: next_digest_42")).toHaveTextContent("next_digest_42");
  },
};

export const WithoutReferenceId: Story = {
  args: {
    error: new Error("Network down"),
    reset: fn(),
    title: "Unable to load",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Unable to load" })).toBeInTheDocument();
    expect(canvas.queryByText(/Reference ID:/)).toBeNull();
    await expect(canvas.getByRole("button", { name: "Try again" })).toBeEnabled();
  },
};
