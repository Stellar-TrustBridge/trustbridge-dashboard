/**
 * `/dashboard/queue` dead-letter retry flow (issue #958).
 *
 * The retry is a privileged POST, so these tests check what is sent as well as
 * what is shown: one request, only after the confirm dialog, carrying the
 * `Origin` header that `assertSameOrigin` checks (see docs/CSRF.md).
 */

import { expect, test, type Page, type Request, type Route } from "@playwright/test";

import {
  interceptApi,
  mockMaintainerSession,
  signInWithSessionCookie,
} from "./helpers";

const failedJob = {
  id: "job-failed-1",
  type: "recheck.batch",
  status: "failed",
  error: "Horizon rate limit exceeded",
  attempts: 3,
  createdAt: "2026-01-15T10:00:00.000Z",
  startedAt: "2026-01-15T10:00:01.000Z",
  completedAt: "2026-01-15T10:00:05.000Z",
};
const otherJob = { ...failedJob, id: "job-failed-2", type: "email.digest" };

const DLQ_URL = "**/api/contributors/queue/dlq";
const RETRY_URL = "**/api/contributors/queue/dlq/*/retry";

/**
 * Serve a stateful dead-letter queue: a job leaves the list only when its
 * retry succeeds. `respond` can be swapped mid-test to change the outcome.
 */
async function mockDlq(page: Page) {
  const dlq = {
    jobs: [failedJob, otherJob],
    retries: [] as Request[],
    succeed: async (route: Route) => {
      dlq.jobs = dlq.jobs.filter((job) => job.id !== failedJob.id);
      await route.fulfill({
        json: { job: { id: failedJob.id, type: failedJob.type, status: "pending" } },
      });
    },
    respond: async (route: Route) => dlq.succeed(route),
  };

  await page.route(DLQ_URL, (route) =>
    route.fulfill({ json: { jobs: dlq.jobs, count: dlq.jobs.length } })
  );
  await page.route(RETRY_URL, (route) => {
    dlq.retries.push(route.request());
    return dlq.respond(route);
  });
  return dlq;
}

const retryButton = (page: Page) =>
  page.getByRole("button", { name: `Retry job ${failedJob.id}` });

async function openConfirmDialog(page: Page) {
  await retryButton(page).click();
  const dialog = page.getByRole("alertdialog", {
    name: "Retry failed DLQ job?",
  });
  await expect(dialog).toContainText(failedJob.id);
  return dialog;
}

async function confirmRetry(page: Page) {
  const dialog = await openConfirmDialog(page);
  await dialog.getByRole("button", { name: "Retry job" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Dead-letter queue — retry flow", () => {
  test.beforeEach(async ({ context, page }) => {
    await signInWithSessionCookie(context, {
      id: "maintainer-1",
      githubUsername: "octocat",
      isMaintainer: true,
    });
    await mockMaintainerSession(page);
    await interceptApi(page, "**/api/notifications", {
      notifications: [],
      unreadCount: 0,
    });
    await interceptApi(page, "**/api/soroban/outbox/dlq", {
      items: [],
      count: 0,
    });
  });

  test("retries a job after confirmation and updates the list", async ({
    page,
  }) => {
    const dlq = await mockDlq(page);
    await page.goto("/dashboard/queue");
    await expect(page.getByText(failedJob.error).first()).toBeVisible();

    const dialog = await openConfirmDialog(page);
    expect(dlq.retries).toHaveLength(0);
    await dialog.getByRole("button", { name: "Retry job" }).click();

    await expect(
      page.getByText(`Job ${failedJob.id} was re-queued.`)
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(retryButton(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: `Retry job ${otherJob.id}` })
    ).toBeVisible();

    expect(dlq.retries).toHaveLength(1);
    const [request] = dlq.retries;
    expect(request.method()).toBe("POST");
    expect(new URL(request.url()).pathname).toBe(
      `/api/contributors/queue/dlq/${failedJob.id}/retry`
    );
    const headers = await request.allHeaders();
    expect(headers.origin).toBe(new URL(page.url()).origin);
    expect(headers["content-type"]).toContain("application/json");
  });

  for (const [how, dismiss] of [
    [
      "Cancel",
      (page: Page) => page.getByRole("button", { name: "Cancel" }).click(),
    ],
    ["Escape", (page: Page) => page.keyboard.press("Escape")],
  ] as const) {
    test(`dismissing the dialog with ${how} sends nothing`, async ({ page }) => {
      const dlq = await mockDlq(page);
      await page.goto("/dashboard/queue");

      const dialog = await openConfirmDialog(page);
      await dismiss(page);

      await expect(dialog).toBeHidden();
      await expect(retryButton(page)).toBeFocused();
      expect(dlq.retries).toHaveLength(0);
    });
  }

  for (const { name, respond, message } of [
    {
      name: "403 when retries are switched off",
      respond: (route: Route) =>
        route.fulfill({
          status: 403,
          json: { error: "Dead-letter retry is currently disabled" },
        }),
      message: "Dead-letter retry is currently disabled",
    },
    {
      name: "500 without a JSON body",
      respond: (route: Route) =>
        route.fulfill({ status: 500, body: "Internal Server Error" }),
      message: "Retry failed. Try again.",
    },
    {
      name: "network failure",
      respond: (route: Route) => route.abort("failed"),
      message:
        "Could not reach the server. Check your connection and try again.",
    },
  ]) {
    test(`${name}: explains the failure and keeps the job`, async ({ page }) => {
      const dlq = await mockDlq(page);
      dlq.respond = respond;
      await page.goto("/dashboard/queue");

      await confirmRetry(page);
      const alert = page.getByRole("alert").filter({ hasText: message });
      await expect(alert).toBeVisible();
      await expect(page.getByText(/was re-queued/)).toHaveCount(0);
      await expect(retryButton(page)).toBeEnabled();

      // The failure is recoverable: a second, freshly confirmed try works.
      dlq.respond = dlq.succeed;
      await confirmRetry(page);
      await expect(
        page.getByText(`Job ${failedJob.id} was re-queued.`)
      ).toBeVisible();
      await expect(alert).toHaveCount(0);
      expect(dlq.retries).toHaveLength(2);
    });
  }
});
