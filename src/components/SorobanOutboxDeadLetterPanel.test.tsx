import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SorobanOutboxDeadLetterPanel } from "@/components/SorobanOutboxDeadLetterPanel";

interface DeadLetterItem {
  id: string;
  action: string;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeItem(overrides: Partial<DeadLetterItem> = {}): DeadLetterItem {
  return {
    id: "dlq-1",
    action: "register_contributor",
    attempts: 3,
    lastError: "Horizon timeout",
    createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    updatedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    ...overrides,
  };
}

function postCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "POST"
  );
}

describe("SorobanOutboxDeadLetterPanel", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("shows a loading state while dead letters are being fetched", () => {
    globalThis.fetch = vi.fn(
      () => new Promise<Response>(() => {})
    ) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    expect(
      screen.getByText("Loading Soroban outbox items...")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("No failed Soroban outbox items.")
    ).not.toBeInTheDocument();
  });

  it("shows the empty state when the API returns no dead letters", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ items: [], count: 0 })
    ) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    expect(
      await screen.findByText("No failed Soroban outbox items.")
    ).toBeInTheDocument();
  });

  it("treats a missing items field as empty instead of crashing", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ count: 0 })
    ) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    expect(
      await screen.findByText("No failed Soroban outbox items.")
    ).toBeInTheDocument();
  });

  it("shows an error state when the API request fails", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ error: "Internal error" }, 500)
    ) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Could not load Soroban outbox dead letters. Try refreshing."
    );
    expect(
      screen.queryByText("No failed Soroban outbox items.")
    ).not.toBeInTheDocument();
  });

  it("shows an error state when fetch rejects", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load Soroban outbox dead letters. Try refreshing."
    );
  });

  it("renders dead-letter entries with relative times and boundary values", async () => {
    const now = Date.now();
    const items: DeadLetterItem[] = [
      makeItem({
        id: "dlq-just-now",
        action: "register_contributor",
        attempts: 0,
        lastError: null,
        updatedAt: new Date(now - 10_000).toISOString(),
      }),
      makeItem({
        id: "dlq-minutes",
        action: "update_metadata",
        attempts: 1,
        lastError: "Horizon timeout\nsecond line",
        updatedAt: new Date(now - 5 * 60_000).toISOString(),
      }),
      makeItem({
        id: "dlq-hours",
        action: "mirror_profile",
        attempts: 99,
        lastError: null,
        updatedAt: new Date(now - 2 * 60 * 60_000).toISOString(),
      }),
      makeItem({
        id: "dlq-days",
        action: "sync_trustline",
        attempts: 2,
        lastError: null,
        updatedAt: new Date(now - 3 * 24 * 60 * 60_000).toISOString(),
      }),
      makeItem({
        id: "dlq-invalid-date",
        action: "sync_balance",
        attempts: 4,
        lastError: null,
        updatedAt: "not-a-date",
      }),
    ];
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ items, count: items.length })
    ) as unknown as typeof fetch;

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    const justNow = await screen.findByTestId(
      "soroban-outbox-item-dlq-just-now"
    );
    expect(justNow).toHaveTextContent("register_contributor");
    expect(justNow).toHaveTextContent("dlq-just-now");
    expect(justNow).toHaveTextContent("0 attempts");
    expect(justNow).toHaveTextContent("updated Just now");
    expect(justNow.querySelector("pre")).not.toBeInTheDocument();

    const minutes = screen.getByTestId("soroban-outbox-item-dlq-minutes");
    expect(minutes).toHaveTextContent("update_metadata");
    expect(minutes).toHaveTextContent("1 attempts");
    expect(minutes).toHaveTextContent("updated 5m ago");
    expect(within(minutes).getByText(/Horizon timeout/)).toBeInTheDocument();
    expect(minutes.querySelector("pre")).toHaveTextContent("second line");

    const hours = screen.getByTestId("soroban-outbox-item-dlq-hours");
    expect(hours).toHaveTextContent("mirror_profile");
    expect(hours).toHaveTextContent("99 attempts");
    expect(hours).toHaveTextContent("updated 2h ago");

    const days = screen.getByTestId("soroban-outbox-item-dlq-days");
    expect(days).toHaveTextContent("sync_trustline");
    expect(days).toHaveTextContent("updated 3d ago");

    const invalidDate = screen.getByTestId("soroban-outbox-item-dlq-invalid-date");
    expect(invalidDate).toHaveTextContent("sync_balance");
    expect(invalidDate).toHaveTextContent("4 attempts");
    expect(invalidDate).toHaveTextContent("updated Never");
  });

  it("opens the confirm dialog on replay and only calls the API after confirming", async () => {
    const items = [
      makeItem({ id: "dlq-1", action: "register_contributor" }),
    ];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          return jsonResponse({
            item: { id: "dlq-1", status: "COMPLETED" },
          });
        }
        return jsonResponse({ items, count: items.length });
      }
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    const replayButton = await screen.findByTestId(
      "replay-soroban-outbox-dlq-1"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(postCalls(fetchMock)).toHaveLength(0);

    await user.click(replayButton);

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Replay Soroban outbox item?")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("register_contributor");
    expect(dialog).toHaveTextContent("dlq-1");
    expect(screen.getByTestId("confirm-dialog-warning")).toHaveTextContent(
      "Resolve the original failure first"
    );
    // Opening the confirmation must not replay anything yet.
    expect(postCalls(fetchMock)).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId("confirm-dialog-confirm"));

    await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
    expect(postCalls(fetchMock)[0][0]).toBe(
      "/api/soroban/outbox/dlq/dlq-1/replay"
    );

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Replay completed for dlq-1.");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("encodes the item id and reports a non-completed replay", async () => {
    const item = makeItem({ id: "item/with space", action: "mirror_profile" });
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          return jsonResponse({
            item: { id: item.id, status: "PENDING" },
          });
        }
        return jsonResponse({ items: [item], count: 1 });
      }
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    await user.click(
      await screen.findByTestId(`replay-soroban-outbox-${item.id}`)
    );
    await user.click(screen.getByTestId("confirm-dialog-confirm"));

    await waitFor(() => expect(postCalls(fetchMock)).toHaveLength(1));
    expect(postCalls(fetchMock)[0][0]).toBe(
      "/api/soroban/outbox/dlq/item%2Fwith%20space/replay"
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Replay attempted for item/with space; the worker will retry if needed."
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("makes no replay request when the dialog is cancelled", async () => {
    const items = [makeItem({ id: "dlq-1" })];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          return jsonResponse({ item: { id: "dlq-1", status: "COMPLETED" } });
        }
        return jsonResponse({ items, count: items.length });
      }
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    await user.click(await screen.findByTestId("replay-soroban-outbox-dlq-1"));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.click(screen.getByTestId("confirm-dialog-cancel"));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
    expect(postCalls(fetchMock)).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("makes no replay request when the dialog is dismissed with Escape", async () => {
    const items = [makeItem({ id: "dlq-1" })];
    const fetchMock = vi.fn(async () =>
      jsonResponse({ items, count: items.length })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    await user.click(await screen.findByTestId("replay-soroban-outbox-dlq-1"));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
    expect(postCalls(fetchMock)).toHaveLength(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows the replay API error and closes the dialog when replay fails", async () => {
    const items = [makeItem({ id: "dlq-1" })];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") {
          return jsonResponse({ error: "Outbox item already completed" }, 409);
        }
        return jsonResponse({ items, count: items.length });
      }
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const user = userEvent.setup();

    renderWithClient(<SorobanOutboxDeadLetterPanel />);

    await user.click(await screen.findByTestId("replay-soroban-outbox-dlq-1"));
    await user.click(screen.getByTestId("confirm-dialog-confirm"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Outbox item already completed");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(postCalls(fetchMock)).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
