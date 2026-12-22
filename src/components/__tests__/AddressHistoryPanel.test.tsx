import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AddressHistoryPanel, fetchAddressHistory } from "../AddressHistoryPanel";

function renderPanel() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AddressHistoryPanel csrfToken="test-csrf" />
    </QueryClientProvider>
  );
}

const pageOne = {
  history: [
    {
      stellarAddress: "GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCDEFGHIJKLMN",
      changeType: "updated",
      recordedAt: "2026-01-02T00:00:00.000Z",
      addressRedacted: false,
    },
  ],
  nextCursor: "cursor-2",
  hasMore: true,
};

const pageTwo = {
  history: [
    {
      stellarAddress: "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
      changeType: "initial",
      recordedAt: "2026-01-01T00:00:00.000Z",
      addressRedacted: false,
    },
  ],
  nextCursor: null,
  hasMore: false,
};

describe("AddressHistoryPanel", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("shows an announced loading state and renders an accessible history table", async () => {
    let resolveFetch!: (value: unknown) => void;
    global.fetch = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    ) as unknown as typeof fetch;

    renderPanel();

    expect(screen.getByTestId("address-history-loading")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("address-history-loading")).toHaveAttribute("aria-live", "polite");

    resolveFetch({
      ok: true,
      json: async () => ({
        history: [
          {
            stellarAddress: "GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCDEFGHIJKLMN",
            changeType: "initial",
            recordedAt: "2026-01-01T00:00:00.000Z",
            addressRedacted: false,
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    });

    const table = await screen.findByTestId("address-history-table");
    expect(table.tagName).toBe("TABLE");
    expect(screen.getByText("Registered Stellar address history")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Change" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Address" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "When" })).toBeInTheDocument();
  });

  it("shows a permission message (not an empty list) on 401/403", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({}),
    }) as unknown as typeof fetch;

    renderPanel();

    const alert = await screen.findByTestId("address-history-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(/do not have permission/i);
    expect(screen.queryByTestId("address-history-empty")).not.toBeInTheDocument();
    expect(screen.queryByTestId("address-history-retry")).not.toBeInTheDocument();
  });

  it("shows a network error with retry and recovers on retry", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ history: [], nextCursor: null, hasMore: false }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    renderPanel();

    const alert = await screen.findByTestId("address-history-error");
    expect(alert).toHaveTextContent(/could not load your address history/i);
    const retry = screen.getByTestId("address-history-retry");
    await user.click(retry);

    await waitFor(() => {
      expect(screen.getByTestId("address-history-empty")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renders an empty history state", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ history: [], nextCursor: null, hasMore: false }),
    }) as unknown as typeof fetch;

    renderPanel();

    const empty = await screen.findByTestId("address-history-empty");
    expect(empty).toHaveTextContent(/no address history yet/i);
  });

  it("loads the next page when Load more is clicked", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => pageOne })
      .mockResolvedValueOnce({ ok: true, json: async () => pageTwo });
    global.fetch = fetchMock as unknown as typeof fetch;

    renderPanel();

    await screen.findByTestId("address-history-table");
    expect(screen.getAllByTestId("address-history-entry")).toHaveLength(1);

    await user.click(screen.getByTestId("address-history-load-more"));

    await waitFor(() => {
      expect(screen.getAllByTestId("address-history-entry")).toHaveLength(2);
    });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/address-history?cursor=cursor-2",
      expect.any(Object)
    );
  });
});

describe("fetchAddressHistory", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("throws a permission error for 401 responses", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 401 }) as unknown as typeof fetch;
    await expect(fetchAddressHistory("csrf")).rejects.toMatchObject({
      name: "AddressHistoryRequestError",
      status: 401,
      message: expect.stringMatching(/permission/i),
    });
  });
});
