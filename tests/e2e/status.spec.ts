/**
 * Issue #384 — smoke test for the public /status health page.
 *
 * The status page (src/app/status/) is the operator-facing health view: it
 * server-renders a health snapshot via runHealthChecks() and hands it to
 * StatusClient, which adds the "Check now" refresh control (#309). This spec
 * confirms the page loads without authentication and renders its key content:
 * the heading, last-updated timestamp, overall status banner, the five
 * component checks, and the manual refresh path.
 *
 * Environment-dependent details are asserted against the full set of possible
 * values instead of one pinned label: the overall banner and per-check badges
 * depend on live probes (database reachable, Horizon/RPC reachable) which
 * differ between local runs (placeholder DATABASE_URL → "Service disruption")
 * and CI (reachable Postgres without migrations → "Partial degradation").
 * The refresh control is exercised against a mocked /api/health payload —
 * per docs/E2E_TESTING.md, route mocks are registered before page.goto().
 *
 * No session is needed: /status is deliberately outside the middleware auth
 * matcher (src/middleware.ts), so the smoke test also proves it stays public.
 *
 * Issue #906 — every page and public API response must carry the baseline
 * security headers (CSP, frame-ancestors, Referrer-Policy, and HSTS on
 * production-like runs). The assertions below pin those headers on /status and
 * on the public /api/health route so a config refactor cannot silently drop
 * them.
 */

import { test, expect } from "@playwright/test";

import { interceptApi } from "./helpers";

/** Canned health snapshot served to the "Check now" refresh (issue #309). */
const refreshedHealth = {
  status: "ok",
  timestamp: "2026-01-01T12:00:00.000Z",
  checks: {
    database: { status: "ok", latencyMs: 3 },
    horizon: { status: "ok", latencyMs: 42 },
    sorobanRpc: { status: "ok", latencyMs: 17 },
    csvStaleness: {
      status: "ok",
      staleCount: 0,
      totalCount: 3,
      stalePercent: 0,
      warning: "",
    },
    contractSync: { status: "ok", lastRunAt: null },
  },
  version: "0.1.0",
} as const;

/** Every label StatusClient can render for the overall banner. */
const overallLabels = [
  "All systems operational",
  "Partial degradation",
  "Service disruption",
];

/** The per-service rows StatusClient renders, in order. */
const componentRows = [
  "Dashboard",
  "Database",
  "Horizon (Stellar)",
  "Soroban RPC",
  "Data freshness",
];

/**
 * Issue #906 — baseline security headers expected on every page and public API
 * response. HSTS is only asserted on production-like runs (see
 * docs/E2E_TESTING.md); local http:// runs cannot set it.
 */
function assertSecurityHeaders(headers: Record<string, string>, label: string) {
  const csp = headers["content-security-policy"];
  expect(csp, `${label}: missing Content-Security-Policy`).toBeTruthy();
  expect(csp, `${label}: CSP must set frame-ancestors`).toMatch(
    /frame-ancestors\s+'none'/
  );

  const referrer = headers["referrer-policy"];
  expect(referrer, `${label}: missing Referrer-Policy`).toBeTruthy();
  expect(referrer, `${label}: unexpected Referrer-Policy`).toMatch(
    /strict-origin-when-cross-origin|no-referrer/
  );

  if (process.env.E2E_PRODUCTION_LIKE === "1") {
    const hsts = headers["strict-transport-security"];
    expect(hsts, `${label}: missing Strict-Transport-Security`).toBeTruthy();
    expect(hsts, `${label}: HSTS must set max-age`).toMatch(/max-age=\d+/);
  }
}

test.describe("Status page smoke", () => {
  test("loads without auth and renders the health overview", async ({ page }) => {
    // No session helpers on purpose — /status must stay public.
    const response = await page.goto("/status");

    // Issue #906 — the page response must carry the baseline security headers.
    expect(response, "/status: no response").toBeTruthy();
    assertSecurityHeaders(
      response!.headers(),
      "/status"
    );

    // Scope to <main> so the global Header's nav links (which also contain
    // "Dashboard") cannot collide with the component rows.
    const main = page.getByRole("main");

    // Heading renders on both the healthy path and the fetch-failed fallback.
    await expect(
      main.getByRole("heading", { name: "Service status", level: 1 })
    ).toBeVisible();

    // Healthy SSR snapshot: last-updated timestamp with an ISO datetime.
    await expect(main.getByText("Last updated:")).toBeVisible();
    await expect(main.locator("time")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);

    // Overall banner shows one of the three known labels.
    await expect(
      main.getByText(new RegExp(overallLabels.join("|")))
    ).toBeVisible();

    // All five component checks are listed under the Components section.
    await expect(main.getByText("Components")).toBeVisible();
    for (const row of componentRows) {
      await expect(main.getByText(row)).toBeVisible();
    }

    // Manual refresh control and the auto-refresh note (#309).
    await expect(
      main.getByRole("button", { name: "Check service status now" })
    ).toBeVisible();
    await expect(
      main.getByText(/Auto-refreshes every 30 seconds/)
    ).toBeVisible();
  });

  test("refreshes the snapshot from /api/health via 'Check now'", async ({
    page,
  }) => {
    await interceptApi(page, "**/api/health", refreshedHealth);
    await page.goto("/status");

    const main = page.getByRole("main");
    await expect(
      main.getByRole("heading", { name: "Service status", level: 1 })
    ).toBeVisible();

    await main.getByRole("button", { name: "Check service status now" }).click();

    // The mocked snapshot drives the UI: all-systems banner plus fixture-only
    // content ("3 contributors tracked") that the initial SSR snapshot does
    // not contain in local or CI environments.
    await expect(main.getByText("All systems operational")).toBeVisible();
    await expect(main.getByText("3 contributors tracked")).toBeVisible();

    // The refresh result is announced through the aria-live region.
    await expect(main.getByRole("status")).toContainText(/Status updated at/);

    // The control is usable again after the refresh settles.
    await expect(
      main.getByRole("button", { name: "Check service status now" })
    ).toBeEnabled();
  });

  test("public /api/health response carries the security headers", async ({
    request,
  }) => {
    // Issue #906 — the public API route must also carry the baseline headers.
    const response = await request.get("/api/health");
    expect(response.ok(), "/api/health: non-OK status").toBeTruthy();
    assertSecurityHeaders(response.headers(), "/api/health");
  });

  test("shows degraded Horizon state and allows retry via Check now", async ({
    page,
  }) => {
    // Mirrors a rate-limited Horizon probe (see tests/mocks horizon fixtures):
    // overall becomes degraded while other services remain operational.
    const degradedHorizon = {
      ...refreshedHealth,
      status: "degraded",
      timestamp: "2026-01-01T12:05:00.000Z",
      checks: {
        ...refreshedHealth.checks,
        horizon: { status: "degraded", latencyMs: 2500 },
      },
    } as const;

    await interceptApi(page, "**/api/health", degradedHorizon);
    await page.goto("/status");

    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Check service status now" }).click();

    await expect(main.getByText("Partial degradation")).toBeVisible();
    // Horizon row shows degraded badge/icon; overall banner uses amber warning icon.
    const horizonRow = main.locator("div", { hasText: "Horizon (Stellar)" }).filter({ hasText: "Used for trustline and balance checks" }).first();
    await expect(horizonRow.getByText("Degraded")).toBeVisible();
    await expect(horizonRow.locator("svg.text-amber-500")).toBeVisible();
    await expect(main.locator("div").filter({ hasText: "Partial degradation" }).locator("svg.text-amber-500").first()).toBeVisible();

    // Retry behavior: control is enabled and can fetch again.
    const checkNow = main.getByRole("button", { name: "Check service status now" });
    await expect(checkNow).toBeEnabled();
    await checkNow.click();
    await expect(main.getByRole("status")).toContainText(/Status updated at/);
  });

  test("shows Soroban RPC outage state and surfaces retry control", async ({
    page,
  }) => {
    // Soroban-down case: RPC probe fails while Horizon stays healthy.
    const sorobanDown = {
      ...refreshedHealth,
      status: "error",
      timestamp: "2026-01-01T12:06:00.000Z",
      checks: {
        ...refreshedHealth.checks,
        sorobanRpc: { status: "error", latencyMs: 12000 },
      },
    } as const;

    await interceptApi(page, "**/api/health", sorobanDown);
    await page.goto("/status");

    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Check service status now" }).click();

    await expect(main.getByText("Service disruption")).toBeVisible();
    const sorobanRow = main.locator("div", { hasText: "Soroban RPC" }).filter({ hasText: "Used for on-chain contract events" }).first();
    await expect(sorobanRow.getByText("Outage")).toBeVisible();
    await expect(sorobanRow.locator("svg.text-destructive")).toBeVisible();
    await expect(main.locator("div").filter({ hasText: "Service disruption" }).locator("svg.text-destructive").first()).toBeVisible();

    // Retry remains available after an outage snapshot.
    await expect(
      main.getByRole("button", { name: "Check service status now" })
    ).toBeEnabled();
  });

  test("handles a slow health refresh and recovers on retry", async ({
    page,
  }) => {
    // Slow-response case: first refresh is delayed, second succeeds.
    let calls = 0;
    const slowThenHealthy = async (route: import("@playwright/test").Route) => {
      calls += 1;
      if (calls === 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ...refreshedHealth,
            status: "degraded",
            timestamp: "2026-01-01T12:07:00.000Z",
            checks: {
              ...refreshedHealth.checks,
              horizon: { status: "degraded", latencyMs: 3000 },
            },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...refreshedHealth,
          timestamp: "2026-01-01T12:07:30.000Z",
        }),
      });
    };

    await page.route("**/api/health", slowThenHealthy);
    await page.goto("/status");

    const main = page.getByRole("main");
    const checkNow = main.getByRole("button", { name: "Check service status now" });
    await checkNow.click();

    // While delayed, the control shows checking state and is disabled.
    await expect(main.getByRole("button", { name: "Check service status now" })).toBeDisabled();
    await expect(main.getByRole("button", { name: "Check service status now" })).toContainText("Checking…");

    await expect(main.getByText("Partial degradation")).toBeVisible();
    await expect(checkNow).toBeEnabled();

    // Retry after slow/degraded response returns to healthy.
    await checkNow.click();
    await expect(main.getByText("All systems operational")).toBeVisible();
    await expect(main.getByRole("status")).toContainText(/Status updated at/);
  });
});
