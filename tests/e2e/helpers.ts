import { encode } from "next-auth/jwt";
import type { Page } from "@playwright/test";

const BASE_URLS = ["http://127.0.0.1:3000", "http://localhost:3000"];

export async function signInAsMaintainer(
  page: Page,
  organizations = ["stellar"]
) {
  await addSessionCookie(page, {
    sub: "e2e-maintainer",
    githubUsername: "wave-maintainer",
    isMaintainer: true,
    organizations,
  });
}

export async function signInAsContributor(page: Page) {
  await addSessionCookie(page, {
    sub: "e2e-contributor",
    githubUsername: "wave-contributor",
    isMaintainer: false,
    organizations: [],
  });
}

async function addSessionCookie(
  page: Page,
  tokenPayload: {
    sub: string;
    githubUsername: string;
    isMaintainer: boolean;
    organizations: string[];
  }
) {
  const token = await encode({
    secret: process.env.NEXTAUTH_SECRET ?? "trustbridge-e2e-secret",
    token: tokenPayload,
  });

  await page.context().addCookies(
    BASE_URLS.map((url) => ({
      name: "next-auth.session-token",
      value: token,
      url,
      httpOnly: true,
      sameSite: "Lax" as const,
    }))
  );
}

export async function mockContributors(
  page: Page,
  response: { status?: number; body: unknown }
) {
  await page.route("**/api/contributors", (route) =>
    route.fulfill({
      status: response.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(response.body),
    })
  );
}

export async function mockProfile(
  page: Page,
  username: string,
  response: { status?: number; body?: unknown }
) {
  await page.route(`**/api/profiles/${encodeURIComponent(username)}`, (route) =>
    route.fulfill({
      status: response.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(
        response.body ?? { error: "Profile not found" }
      ),
    })
  );
}
