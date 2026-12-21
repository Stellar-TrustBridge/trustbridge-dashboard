import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getServerSession, redirect, routerReplace } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  routerReplace: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock("next-auth", () => ({ getServerSession }));
vi.mock("next/navigation", () => ({
  redirect,
  useRouter: () => ({ replace: routerReplace }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));

import DashboardLayout from "@/app/dashboard/layout";

describe("DashboardLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated visitors", async () => {
    getServerSession.mockResolvedValue(null);

    await expect(DashboardLayout({ children: "Dashboard" })).rejects.toThrow(
      "NEXT_REDIRECT:/"
    );
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("denies authenticated contributors", async () => {
    getServerSession.mockResolvedValue({
      user: { isMaintainer: false, organizations: [] },
    });

    await expect(DashboardLayout({ children: "Dashboard" })).rejects.toThrow(
      "NEXT_REDIRECT:/register?error=maintainer"
    );
  });

  it("shows the organization switcher only for multi-organization maintainers", async () => {
    getServerSession.mockResolvedValue({
      user: { isMaintainer: true, organizations: ["stellar", "trustbridge"] },
    });
    const multiOrg = await DashboardLayout({ children: "Dashboard" });
    expect(renderToStaticMarkup(multiOrg)).toContain("Organization switcher");

    getServerSession.mockResolvedValue({
      user: { isMaintainer: true, organizations: ["stellar"] },
    });
    const singleOrg = await DashboardLayout({ children: "Dashboard" });
    expect(renderToStaticMarkup(singleOrg)).not.toContain(
      "Organization switcher"
    );
  });
});
