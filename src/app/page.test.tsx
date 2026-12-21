import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, getDashboardStats } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getDashboardStats: vi.fn(),
}));

vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/registrations", () => ({ getDashboardStats }));
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/SignInButton", () => ({
  SignInButton: ({ children }: { children: React.ReactNode }) => (
    <button data-testid="github-sign-in" type="button">
      {children}
    </button>
  ),
}));

import HomePage from "@/app/page";

describe("HomePage", () => {
  beforeEach(() => {
    delete process.env.MAINTENANCE_MODE;
    getDashboardStats.mockResolvedValue({
      totalContributors: 5,
      readyCount: 3,
      readyPercent: 60,
    });
  });

  it("offers a GitHub sign-in CTA to signed-out visitors", async () => {
    getServerSession.mockResolvedValue(null);

    const markup = renderToStaticMarkup(await HomePage());

    expect(markup).toContain("Sign in with GitHub");
  });

  it("shows registration and dashboard destinations to a maintainer", async () => {
    getServerSession.mockResolvedValue({
      user: { id: "maintainer-1", isMaintainer: true },
    });

    const markup = renderToStaticMarkup(await HomePage());

    expect(markup).toContain("View or update your registration");
    expect(markup).toContain('href="/dashboard"');
    expect(markup).toContain("Maintainer dashboard");
  });

  it("pauses registration CTAs during maintenance", async () => {
    process.env.MAINTENANCE_MODE = "true";
    getServerSession.mockResolvedValue(null);

    const markup = renderToStaticMarkup(await HomePage());

    expect(markup).toContain("Registration is temporarily paused");
    expect(markup).not.toContain('data-testid="github-sign-in"');
  });
});
