import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, waitFor, within } from "@storybook/test";

import { DisputePanel } from "@/components/DisputePanel";
import type { ContributorRow } from "@/types";

import { json, mockApi, pending, withProviders } from "./support";

const contributors: ContributorRow[] = [
  {
    id: "reg-1",
    githubUsername: "alice",
    stellarAddress: "GDN4HXCOFEJADEB7ITEAEH4WTY6DA4BXYXLCBIQS3CBXIH5JUBV5GCD2",
    funded: true,
    trustlineReady: true,
    trustlineAuthorized: true,
    xlmBalance: "15",
    spendableXlmBalance: "13",
    readiness: "ready",
    verified: true,
    lastCheckedAt: "2026-01-01T11:00:00.000Z",
    banned: false,
    usdcBalance: "0",
    horizonLatencyMs: null,
  },
];

const disputes = {
  disputes: [
    {
      id: "disp-1",
      registrationId: "reg-1",
      reason: "Wrong payout address on record",
      proofCid: null,
      status: "OPEN",
      createdAt: "2026-01-01T10:00:00.000Z",
    },
  ],
  hasMore: false,
};

const meta: Meta<typeof DisputePanel> = {
  title: "Forms/DisputePanel",
  component: DisputePanel,
  decorators: [withProviders],
  args: { contributors },
};

export default meta;
type Story = StoryObj<typeof DisputePanel>;

export const Empty: Story = {
  beforeEach: mockApi({
    "GET /api/disputes": json({ disputes: [], hasMore: false }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "File dispute" })).toBeEnabled();
    // Empty list renders no dispute items.
    expect(canvasElement.querySelectorAll("li").length).toBe(0);
  },
};

export const ValidationError: Story = {
  beforeEach: mockApi({
    "GET /api/disputes": json({ disputes: [], hasMore: false }),
    "POST /api/disputes": json({ error: "Reason is required." }, 400),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "File dispute" });
    await userEvent.type(canvas.getByLabelText("Dispute reason"), "Bad address");
    await userEvent.click(canvas.getByRole("button", { name: "File dispute" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("Reason is required.");
  },
};

export const Submitting: Story = {
  beforeEach: mockApi({
    "GET /api/disputes": json({ disputes: [], hasMore: false }),
    "POST /api/disputes": pending,
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "File dispute" });
    await userEvent.type(canvas.getByLabelText("Dispute reason"), "Wrong address");
    await userEvent.click(canvas.getByRole("button", { name: "File dispute" }));
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Filing..." })).toBeDisabled(),
    );
  },
};

export const Success: Story = {
  beforeEach: mockApi({
    "GET /api/disputes": json(disputes),
    "POST /api/disputes": json({ dispute: disputes.disputes[0] }),
  }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Wrong payout address on record")).toBeInTheDocument();
    await expect(canvas.getByText("OPEN")).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Validate dispute" })).toBeEnabled();
  },
};
