import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useQuery, useMutation, useQueryClient, useSession, useSearchParams } =
  vi.hoisted(() => ({
    useQuery: vi.fn(),
    useMutation: vi.fn(),
    useQueryClient: vi.fn(),
    useSession: vi.fn(),
    useSearchParams: vi.fn(),
  }));

vi.mock("@tanstack/react-query", () => ({
  useQuery,
  useMutation,
  useQueryClient,
}));
vi.mock("next-auth/react", () => ({ useSession }));
vi.mock("next/navigation", () => ({ useSearchParams }));
vi.mock("@/components/AddressInput", () => ({
  AddressInput: () => <input aria-label="Stellar address" />,
}));
vi.mock("@/components/TrustlineGuidancePanel", () => ({
  TrustlineGuidancePanel: () => <div>Trustline guidance</div>,
}));
vi.mock("@/components/TrustlineStatusBadge", () => ({
  TrustlineStatusBadge: () => <span>Ready</span>,
}));

import { RegisterClient } from "@/app/register/RegisterClient";

describe("RegisterClient", () => {
  beforeEach(() => {
    useQuery.mockReturnValue({
      data: {
        registration: {
          stellarAddress: "GTESTADDRESS",
          readiness: "ready",
        },
      },
    });
    useMutation.mockReturnValue({
      isPending: false,
      isError: false,
      mutate: vi.fn(),
    });
    useQueryClient.mockReturnValue({ invalidateQueries: vi.fn() });
    useSession.mockReturnValue({
      data: { user: { githubUsername: "octocat" } },
    });
    useSearchParams.mockReturnValue(new URLSearchParams());
  });

  it("shows existing registration status for a registered contributor", () => {
    const markup = renderToStaticMarkup(<RegisterClient />);

    expect(markup).toContain("Current registration");
    expect(markup).toContain("GTESTADDRESS");
  });

  it("surfaces the maintainer denial query state", () => {
    useSearchParams.mockReturnValue(new URLSearchParams("error=maintainer"));

    const markup = renderToStaticMarkup(<RegisterClient />);

    expect(markup).toContain("Maintainer dashboard requires membership");
  });

  it("keeps existing status visible but disables registration updates in maintenance", () => {
    const markup = renderToStaticMarkup(
      <RegisterClient maintenanceMode />
    );

    expect(markup).toContain("Current registration");
    expect(markup).toContain("temporarily paused for maintenance");
    expect(markup).toContain('disabled=""');
    expect(markup).toContain("Registration paused");
  });
});
