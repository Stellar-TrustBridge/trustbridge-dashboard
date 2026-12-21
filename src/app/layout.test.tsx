import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { cookies } = vi.hoisted(() => ({
  cookies: vi.fn(() => ({
    get: () => ({ value: "fr-CA" }),
  })),
}));

vi.mock("next/headers", () => ({ cookies }));
vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "font-inter" }),
}));
vi.mock("@/components/Providers", () => ({
  Providers: ({ children }: { children: React.ReactNode }) => (
    <main id="main-content" tabIndex={-1}>
      {children}
    </main>
  ),
}));

import RootLayout from "@/app/layout";

describe("RootLayout", () => {
  it("uses the active locale and provides a skip link landmark", () => {
    const markup = renderToStaticMarkup(
      RootLayout({ children: <p>Page content</p> })
    );

    expect(markup).toContain('<html lang="fr-CA"');
    expect(markup).toContain('href="#main-content"');
    expect(markup).toContain("Skip to content");
    expect(markup).toContain('id="main-content"');
  });
});
