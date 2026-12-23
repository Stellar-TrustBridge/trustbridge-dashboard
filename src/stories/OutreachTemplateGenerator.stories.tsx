import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";

import { OutreachTemplateGenerator } from "@/components/OutreachTemplateGenerator";

const meta: Meta<typeof OutreachTemplateGenerator> = {
  title: "Forms/OutreachTemplateGenerator",
  component: OutreachTemplateGenerator,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    waveNumber: 3,
    supportEmail: "support@trustbridge.dev",
  },
};

export default meta;
type Story = StoryObj<typeof OutreachTemplateGenerator>;

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Generate Template" })).toBeEnabled();
    // No preview until generated.
    expect(canvas.queryByRole("button", { name: "Copy to Clipboard" })).toBeNull();
  },
};

export const GeneratedSuccess: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Contributor Name (optional)"), "Alice");
    await userEvent.click(canvas.getByRole("button", { name: "Generate Template" }));
    await expect(canvas.getByRole("button", { name: "Copy to Clipboard" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Download" })).toBeInTheDocument();
    await expect(canvas.getByText(/Wave 3/)).toBeInTheDocument();
  },
};

export const LocaleSwitchClearsStalePreview: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Generate Template" }));
    await expect(canvas.getByRole("button", { name: "Copy to Clipboard" })).toBeInTheDocument();

    // Switching locale invalidates the preview so stale localized dates are not copied.
    await userEvent.selectOptions(canvas.getByLabelText("Language / Region"), "es");
    await expect(canvas.queryByRole("button", { name: "Copy to Clipboard" })).toBeNull();
  },
};
