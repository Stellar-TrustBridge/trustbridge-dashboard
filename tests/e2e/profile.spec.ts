import { expect, test } from "@playwright/test";

import { expectNoSeriousAxeViolations } from "./axe-baseline";
import { mockProfile } from "./helpers";

test.describe("public contributor profiles", () => {
  test("shows opted-in profile fields and passes the axe check", async ({
    page,
  }) => {
    await mockProfile(page, "octocat", {
      body: {
        profile: {
          githubUsername: "octocat",
          profilePublic: true,
          stellarAddress: "GEXAMPLEPUBLICWALLET",
          readiness: "ready",
        },
      },
    });

    await page.goto("/profile/octocat");

    await expect(
      page.getByRole("heading", { name: "@octocat" })
    ).toBeVisible();
    await expect(page.getByText("GEXAMPLEPUBLICWALLET")).toBeVisible();
    await expectNoSeriousAxeViolations(page);
  });

  test("does not expose a wallet address for private profiles", async ({
    page,
  }) => {
    await mockProfile(page, "private-user", {
      body: {
        profile: {
          githubUsername: "private-user",
          profilePublic: false,
        },
      },
    });

    await page.goto("/profile/private-user");

    await expect(page.getByText("This profile is private.")).toBeVisible();
    await expect(page.getByText("GSECRETWALLET")).toHaveCount(0);
    await expect(page.getByText("Stellar address")).toHaveCount(0);
  });

  test("shows a not-found page for an unknown profile", async ({ page }) => {
    await mockProfile(page, "missing-user", {
      status: 404,
      body: { error: "Profile not found" },
    });

    await page.goto("/profile/missing-user");

    await expect(
      page.getByRole("heading", { name: "Profile not found" })
    ).toBeVisible();
  });
});
