import { test, expect } from "@playwright/test";

import { signInAsContributor, signInWithSessionCookie, mockSession } from "./helpers";

const maintenanceEnabled = new Set(["1", "true", "on", "yes", "enabled"]).has(
  (process.env.MAINTENANCE ?? "").trim().toLowerCase()
);

test.describe("Home and register pages", () => {
  test("signed-out visitors are offered GitHub sign-in to register", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("button", { name: /register your stellar address/i }).first()
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /maintainer dashboard/i })).toHaveCount(
      0
    );
  });

  test("signed-in contributors can open registration and see an existing registration", async ({
    context,
    page,
  }) => {
    await signInAsContributor(context, page);
    await page.route("**/api/register", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          registration: {
            stellarAddress:
              "GAREADY7777777777777777777777777777777777777777777777777",
            readiness: "ready",
          },
          checklistCompleted: {},
        }),
      });
    });

    await page.goto("/");
    await expect(
      page.getByRole("link", { name: /register your stellar address/i }).first()
    ).toBeVisible();
    await page.goto("/register");

    await expect(page.getByTestId("current-registration")).toBeVisible();
    await expect(page.getByTestId("current-registration-address")).toHaveText(
      "GAREADY7777777777777777777777777777777777777777777777777"
    );
  });

  test("maintainers are offered a dashboard link", async ({ context, page }) => {
    await signInWithSessionCookie(context, { isMaintainer: true });
    await mockSession(page, { isMaintainer: true });
    await page.goto("/");

    await expect(
      page.getByRole("link", { name: /maintainer dashboard/i })
    ).toBeVisible();
  });

  test("registration explains a maintainer-only dashboard denial", async ({
    context,
    page,
  }) => {
    await signInAsContributor(context, page);
    await page.goto("/register?error=maintainer");

    await expect(page.getByTestId("maintainer-error")).toContainText(
      /requires membership in the configured github organization/i
    );
  });

  test("maintenance mode is announced on both public and registration pages", async ({
    context,
    page,
  }) => {
    test.skip(
      !maintenanceEnabled,
      "Run with MAINTENANCE=1 to cover the maintenance-mode banner"
    );
    await signInAsContributor(context, page);

    await page.goto("/");
    await expect(page.getByTestId("maintenance-banner")).toBeVisible();
    await page.goto("/register");
    await expect(page.getByTestId("maintenance-banner")).toBeVisible();
  });
});
