import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";

import { ApiKeyPanel } from "@/components/ApiKeyPanel";

import { json, mockApi, pending, withProviders } from "./support";

const meta: Meta<typeof ApiKeyPanel> = {
  title: "Forms/ApiKeyPanel",
  component: ApiKeyPanel,
  decorators: [withProviders],
};

export default meta;
type Story = StoryObj<typeof ApiKeyPanel>;

export const Empty: Story = {
  beforeEach: mockApi({
    "GET /api/settings/api-keys": json({ keys: [] }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("api-keys-empty")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Create key" })).toBeEnabled();
  },
};

export const ValidationError: Story = {
  beforeEach: mockApi({
    "GET /api/settings/api-keys": json({ keys: [] }),
    "POST /api/settings/api-keys": json({ error: "Name already exists" }, 400),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("api-keys-empty");
    await userEvent.type(canvas.getByTestId("api-key-name-input"), "nightly-export");
    await userEvent.click(canvas.getByTestId("create-key-submit"));
    const alert = await canvas.findByTestId("create-key-error");
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toHaveTextContent("Name already exists");
  },
};

export const Submitting: Story = {
  beforeEach: mockApi({
    "GET /api/settings/api-keys": json({ keys: [] }),
    "POST /api/settings/api-keys": pending,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("api-keys-empty");
    await userEvent.type(canvas.getByTestId("api-key-name-input"), "nightly-export");
    await userEvent.click(canvas.getByTestId("create-key-submit"));
    await waitFor(() => expect(canvas.getByRole("button", { name: /Creating/ })).toBeDisabled());
  },
};

export const CreatedSecretShownOnce: Story = {
  beforeEach: mockApi({
    "GET /api/settings/api-keys": json({ keys: [] }),
    "POST /api/settings/api-keys": json({
      key: {
        id: "key-1",
        name: "nightly-export",
        scopes: ["export:read"],
        createdAt: "2026-01-01T12:00:00.000Z",
        revokedAt: null,
        expiresAt: null,
        lastUsedAt: null,
        secret: "tbk_test_secret_123",
      },
      warning: "shown once",
    }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByTestId("api-keys-empty");
    await userEvent.type(canvas.getByTestId("api-key-name-input"), "nightly-export");
    await userEvent.click(canvas.getByTestId("create-key-submit"));

    const banner = await canvas.findByTestId("secret-banner");
    await expect(banner).toHaveAttribute("role", "alert");
    await expect(canvas.getByTestId("secret-value")).toHaveTextContent("tbk_test_secret_123");

    // Shown once: dismiss removes it from the DOM.
    await userEvent.click(canvas.getByTestId("dismiss-secret"));
    await waitFor(() => expect(canvas.queryByTestId("secret-banner")).toBeNull());
  },
};

export const LoadError: Story = {
  beforeEach: mockApi({
    "GET /api/settings/api-keys": json({ error: "boom" }, 500),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = await canvas.findByTestId("api-keys-error");
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toHaveTextContent("Failed to load API keys.");
  },
};
