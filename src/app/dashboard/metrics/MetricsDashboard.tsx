"use client";

import { useQuery } from "@tanstack/react-query";

import type { ReadinessStatus } from "@/types";

interface ContributorsResponse {
  contributors: { readiness: ReadinessStatus }[];
}

const readinessLabels: Record<ReadinessStatus, string> = {
  ready: "Ready",
  low_reserve: "Low reserve",
  not_ready: "Not ready",
};

const readinessOrder: ReadinessStatus[] = [
  "ready",
  "low_reserve",
  "not_ready",
];

function isReadinessStatus(value: unknown): value is ReadinessStatus {
  return readinessOrder.some((status) => status === value);
}

function isContributorsResponse(value: unknown): value is ContributorsResponse {
  if (
    typeof value !== "object" ||
    value === null ||
    !("contributors" in value) ||
    !Array.isArray(value.contributors)
  ) {
    return false;
  }

  return value.contributors.every(
    (contributor: unknown) =>
      typeof contributor === "object" &&
      contributor !== null &&
      "readiness" in contributor &&
      isReadinessStatus(contributor.readiness)
  );
}

export function MetricsDashboard() {
  const contributorsQuery = useQuery({
    queryKey: ["contributors", "metrics"],
    retry: false,
    queryFn: async () => {
      const response = await fetch("/api/contributors");
      if (!response.ok) throw new Error("Unable to load contributor metrics");
      const data: unknown = await response.json();
      if (!isContributorsResponse(data)) {
        throw new Error("Contributor metrics response has an invalid shape");
      }
      return data;
    },
  });

  if (contributorsQuery.isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading metrics"
        className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 py-10 sm:px-6"
      >
        <div className="h-9 w-56 rounded bg-muted" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-xl bg-muted" />
          <div className="h-28 rounded-xl bg-muted" />
          <div className="h-28 rounded-xl bg-muted" />
        </div>
        <div className="h-72 rounded-xl bg-muted" />
      </div>
    );
  }

  if (contributorsQuery.isError || !contributorsQuery.data) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold">Dashboard metrics</h1>
        <p className="mt-6 text-destructive" role="alert">
          Failed to load dashboard metrics. Please retry.
        </p>
      </section>
    );
  }

  const contributors = contributorsQuery.data.contributors;
  const counts: Record<ReadinessStatus, number> = {
    ready: 0,
    low_reserve: 0,
    not_ready: 0,
  };
  contributors.forEach(({ readiness }) => {
    counts[readiness] += 1;
  });

  if (contributors.length === 0) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold">Dashboard metrics</h1>
        <p className="mt-6 rounded-xl border bg-muted/30 p-6 text-muted-foreground">
          No contributor metrics yet. Metrics will appear when contributors
          register.
        </p>
      </section>
    );
  }

  const readyPercent = Math.round(
    (counts.ready / contributors.length) * 100
  );
  const maxCount = Math.max(...Object.values(counts), 1);

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold">Dashboard metrics</h1>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <article className="rounded-xl border bg-card p-6">
          <h2 className="text-sm font-medium text-muted-foreground">
            Contributors
          </h2>
          <p className="mt-2 text-3xl font-bold">{contributors.length}</p>
        </article>
        <article className="rounded-xl border bg-card p-6">
          <h2 className="text-sm font-medium text-muted-foreground">
            Ready for payout
          </h2>
          <p className="mt-2 text-3xl font-bold">{readyPercent}%</p>
        </article>
        <article className="rounded-xl border bg-card p-6">
          <h2 className="text-sm font-medium text-muted-foreground">
            Needs attention
          </h2>
          <p className="mt-2 text-3xl font-bold">
            {contributors.length - counts.ready}
          </p>
        </article>
      </div>

      <figure className="mt-8 rounded-xl border bg-card p-6">
        <figcaption className="text-lg font-semibold">
          Contributor readiness
        </figcaption>
        <div
          role="img"
          aria-label={`Readiness distribution. Ready: ${counts.ready}; Low reserve: ${counts.low_reserve}; Not ready: ${counts.not_ready}`}
          className="mt-6 space-y-5"
        >
          {readinessOrder.map((status) => (
            <div key={status}>
              <div className="mb-2 flex justify-between text-sm">
                <span>{readinessLabels[status]}</span>
                <span>{counts[status]}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-stellar-purple"
                  style={{
                    width: `${(counts[status] / maxCount) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </figure>
    </section>
  );
}
