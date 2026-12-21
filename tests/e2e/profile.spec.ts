import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import { test, expect } from "@playwright/test";

import { E2E_DATABASE_URL } from "./env";
import { filterBaselineViolations } from "./axe-baseline";

const prisma = new PrismaClient({
  datasources: { db: { url: E2E_DATABASE_URL } },
});

const publicUsername = "e2e-public-profile";
const privateUsername = "e2e-private-profile";
const publicAddress =
  "GAPUBLIC111111111111111111111111111111111111111111111111";
const privateAddress =
  "GAPRIVATE22222222222222222222222222222222222222222222222";
const checkedAt = new Date("2026-01-15T12:00:00.000Z");

async function seedProfile(
  githubUsername: string,
  stellarAddress: string,
  profilePublic: boolean,
  showStellarAddress: boolean
) {
  const user = await prisma.user.upsert({
    where: { githubUsername },
    create: {
      githubId: `e2e-${githubUsername}`,
      githubUsername,
      maintainerOrgId: "default",
    },
    update: { maintainerOrgId: "default" },
  });

  await prisma.registration.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      maintainerOrgId: "default",
      stellarAddress,
      profilePublic,
      showStellarAddress,
      funded: true,
      trustlineReady: true,
      trustlineAuthorized: true,
      xlmBalance: "10",
      spendableXlmBalance: "7",
      lastCheckedAt: checkedAt,
    },
    update: {
      maintainerOrgId: "default",
      stellarAddress,
      profilePublic,
      showStellarAddress,
      funded: true,
      trustlineReady: true,
      trustlineAuthorized: true,
      xlmBalance: "10",
      spendableXlmBalance: "7",
      lastCheckedAt: checkedAt,
      deletedAt: null,
    },
  });
}

test.beforeAll(async () => {
  await seedProfile(publicUsername, publicAddress, true, true);
  await seedProfile(privateUsername, privateAddress, false, false);
});

test.afterAll(async () => {
  const users = await prisma.user.findMany({
    where: { githubUsername: { in: [publicUsername, privateUsername] } },
    select: { id: true },
  });
  const userIds = users.map(({ id }) => id);
  await prisma.registration.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({
    where: { githubUsername: { in: [publicUsername, privateUsername] } },
  });
  await prisma.$disconnect();
});

test.describe("Public contributor profiles", () => {
  test("shows the opted-in public profile fields and passes the serious axe gate", async ({
    page,
  }) => {
    const response = await page.goto(`/profile/${publicUsername}`);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: `@${publicUsername}` })
    ).toBeVisible();
    await expect(page.getByText("TrustBridge contributor")).toBeVisible();
    await expect(page.getByText("Readiness")).toBeVisible();
    await expect(page.getByTestId("readiness-badge-ready")).toBeVisible();
    await expect(page.getByText(publicAddress)).toBeVisible();
    await expect(page.getByText("Last checked")).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const seriousViolations = filterBaselineViolations(results.violations).filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical"
    );
    expect(seriousViolations).toEqual([]);
  });

  test("does not render a private profile or its Stellar address", async ({
    page,
  }) => {
    const response = await page.goto(`/profile/${privateUsername}`);

    expect(response?.status()).toBe(404);
    await expect(page.getByText(privateAddress)).toHaveCount(0);
    await expect(page.getByText(/this page could not be found/i)).toBeVisible();
  });

  test("returns 404 for an unknown username", async ({ page }) => {
    const response = await page.goto("/profile/e2e-unknown-profile");

    expect(response?.status()).toBe(404);
    await expect(page.getByText(/this page could not be found/i)).toBeVisible();
  });
});
