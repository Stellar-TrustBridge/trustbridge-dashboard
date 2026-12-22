"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Clock3, History, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn, formatRelativeTime, shortenAddress } from "@/lib/utils";

interface AddressHistoryEntry {
  stellarAddress: string;
  changeType: string;
  recordedAt: string;
  addressRedacted?: boolean;
}

interface AddressHistoryResponse {
  history: AddressHistoryEntry[];
  nextCursor: string | null;
  hasMore: boolean;
}

const CHANGE_TYPE_LABEL: Record<string, string> = {
  initial: "Initial registration",
  updated: "Address updated",
};

export interface AddressHistoryPanelProps {
  className?: string;
  csrfToken?: string;
}

export class AddressHistoryRequestError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AddressHistoryRequestError";
    this.status = status;
  }
}

export async function fetchAddressHistory(
  csrfToken?: string,
  cursor?: string | null
): Promise<AddressHistoryResponse> {
  const headers: Record<string, string> = {};
  if (csrfToken) {
    headers["x-csrf-token"] = csrfToken;
  }
  const url = cursor
    ? `/api/address-history?cursor=${encodeURIComponent(cursor)}`
    : "/api/address-history";
  const response = await fetch(url, { headers });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AddressHistoryRequestError(
        "You do not have permission to view this address history.",
        response.status
      );
    }
    throw new AddressHistoryRequestError(
      "Failed to load address history",
      response.status
    );
  }
  return (await response.json()) as AddressHistoryResponse;
}

export function AddressHistoryPanel({
  className,
  csrfToken,
}: AddressHistoryPanelProps) {
  const historyQuery = useInfiniteQuery({
    queryKey: ["address-history", csrfToken],
    queryFn: ({ pageParam }) => fetchAddressHistory(csrfToken, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined,
  });

  const entries = historyQuery.data?.pages.flatMap((page) => page.history) ?? [];
  const error = historyQuery.error as AddressHistoryRequestError | null;
  const isPermissionError = error?.status === 401 || error?.status === 403;

  return (
    <Card className={cn("border-stellar-purple/20", className)} data-testid="address-history-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <History className="h-5 w-5 text-stellar-purple" />
          Address history
        </CardTitle>
        <CardDescription>
          A timeline of every Stellar address you have registered, newest
          first.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {historyQuery.isLoading && (
          <div
            className="flex items-center justify-center py-10 text-muted-foreground"
            role="status"
            aria-live="polite"
            data-testid="address-history-loading"
          >
            <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
            Loading address history...
          </div>
        )}

        {historyQuery.isError && (
          <div
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-3 text-destructive"
            role="alert"
            data-testid="address-history-error"
          >
            <p>
              {isPermissionError
                ? "You do not have permission to view this address history."
                : "Could not load your address history. Check your connection and try again."}
            </p>
            {!isPermissionError && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                data-testid="address-history-retry"
                onClick={() => void historyQuery.refetch()}
              >
                Retry
              </Button>
            )}
          </div>
        )}

        {!historyQuery.isLoading && !historyQuery.isError && entries.length === 0 && (
          <div
            role="status"
            aria-live="polite"
            data-testid="address-history-empty"
            className="rounded-xl border border-dashed bg-muted/20 px-6 py-10 text-center"
          >
            <Clock3
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-semibold">No address history yet</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              Once you register a Stellar address, changes will show up here so
              you can track what was on file and when.
            </p>
          </div>
        )}

        {!historyQuery.isLoading && !historyQuery.isError && entries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="address-history-table">
              <caption className="sr-only">Registered Stellar address history</caption>
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th scope="col" className="px-3 py-2 font-medium">Change</th>
                  <th scope="col" className="px-3 py-2 font-medium">Address</th>
                  <th scope="col" className="px-3 py-2 font-medium">When</th>
                </tr>
              </thead>
              <tbody data-testid="address-history-list">
                {entries.map((entry, index) => (
                  <tr
                    key={`${entry.recordedAt}-${index}`}
                    className="border-b last:border-0"
                    data-testid="address-history-entry"
                  >
                    <td className="px-3 py-2 font-medium">
                      {CHANGE_TYPE_LABEL[entry.changeType] ?? entry.changeType}
                    </td>
                    <td
                      className="px-3 py-2 font-mono text-xs text-muted-foreground break-all"
                      title={entry.addressRedacted ? undefined : entry.stellarAddress}
                    >
                      {entry.addressRedacted
                        ? entry.stellarAddress
                        : shortenAddress(entry.stellarAddress)}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {formatRelativeTime(entry.recordedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {historyQuery.hasNextPage && (
          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="address-history-load-more"
              disabled={historyQuery.isFetchingNextPage}
              onClick={() => void historyQuery.fetchNextPage()}
            >
              {historyQuery.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
