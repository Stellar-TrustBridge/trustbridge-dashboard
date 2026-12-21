import { expect, test } from "@playwright/test";

import { expectNoSeriousAxeViolations } from "./axe-baseline";
import {
  mockContributors,
  signInAsContributor,
  signInAsMaintainer,
} from "./helpers";

const contributor = (
  id: string,
  readiness: "ready" | "low_reserve" | "not_ready"
) => ({
  id,
  githubUsername: `contributor-${id}`,
  stellarAddress: `GEXAMPLE${id}`,
  trustlineReady: readiness !== "not_ready",
  trustlineAuthorized: readiness !== "not_ready",
  verified: readiness === "ready",
  funded: readiness !== "not_ready",
  xlmBalance: readiness === "ready" ? "20" : "2",
  spendableXlmBalance: readiness === "ready" ? "19" : "1",
  lastCheckedAt: "2026-12-21T00:00:00.000Z",
  readiness,
});

test.describe("maintainer metrics dashboard", () => {
  test("shows the loading skeleton while mocked metrics are pending", async ({
    page,
  }) => {
    await signInAsMaintainer(page);
    await page.route("**/api/contributors", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ contributors: [] }),
      });
    });

    await page.goto("/dashboard/metrics");

    await expect(
      page.getByRole("status", { name: "Loading metrics" })
    ).toBeVisible();
    await expect(
      page.getByText("No contributor metrics yet.")
    ).toBeVisible();
  });

  test("shows the empty state when there are no contributors", async ({
    page,
  }) => {
    await signInAsMaintainer(page);
    await mockContributors(page, { body: { contributors: [] } });

    await page.goto("/dashboard/metrics");

    await expect(
      page.getByText("No contributor metrics yet.")
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Readiness distribution/ })
    ).toHaveCount(0);
  });

  test("renders populated metrics charts and passes axe", async ({ page }) => {
    await signInAsMaintainer(page, ["stellar"]);
    await mockContributors(page, {
      body: {
        contributors: [
          contributor("1", "ready"),
          contributor("2", "ready"),
          contributor("3", "low_reserve"),
          contributor("4", "not_ready"),
        ],
      },
    });

    await page.goto("/dashboard/metrics");

    await expect(
      page.getByRole("heading", { name: "Dashboard metrics" })
    ).toBeVisible();
    await expect(page.getByText("50%")).toBeVisible();
    await expect(
      page.getByRole("img", {
        name: "Readiness distribution. Ready: 2; Low reserve: 1; Not ready: 1",
      })
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page);
  });

  test("shows an actionable error when the metrics API fails", async ({
    page,
  }) => {
    await signInAsMaintainer(page);
    await mockContributors(page, {
      status: 503,
      body: { error: "Unavailable" },
    });

    await page.goto("/dashboard/metrics");

    await expect(
      page.getByText("Failed to load dashboard metrics. Please retry.")
    ).toBeVisible();
  });

  test("rejects malformed contributor metrics", async ({ page }) => {
    await signInAsMaintainer(page);
    await mockContributors(page, {
      body: { contributors: [{ readiness: "unknown" }] },
    });

    await page.goto("/dashboard/metrics");

    await expect(
      page.getByText("Failed to load dashboard metrics. Please retry.")
    ).toBeVisible();
  });

  test("redirects contributors away from maintainer metrics", async ({
    page,
  }) => {
    await signInAsContributor(page);

    await page.goto("/dashboard/metrics");

    await expect(page).toHaveURL(/\/register\?error=maintainer/);
    await expect(
      page.getByText("Maintainer dashboard requires membership")
    ).toBeVisible();
  });
});
