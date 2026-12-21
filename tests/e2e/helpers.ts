import { encode } from "next-auth/jwt";
import type { Page } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:3000";

export async function signInAsMaintainer(
  page: Page,
  organizations = ["stellar"]
) {
  const token = await encode({
    secret: process.env.NEXTAUTH_SECRET ?? "trustbridge-e2e-secret",
    token: {
      sub: "e2e-maintainer",
      githubUsername: "wave-maintainer",
      isMaintainer: true,
      organizations,
    },
  });

  await page.context().addCookies([
    {
      name: "next-auth.session-token",
      value: token,
      url: BASE_URL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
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
