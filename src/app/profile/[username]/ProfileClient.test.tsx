import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useQuery } = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery }));

import { ProfileClient } from "@/app/profile/[username]/ProfileClient";

describe("ProfileClient", () => {
  beforeEach(() => {
    useQuery.mockReset();
  });

  it("shows a private status without rendering the wallet address", () => {
    useQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { githubUsername: "private-user", profilePublic: false },
    });

    const markup = renderToStaticMarkup(
      <ProfileClient username="private-user" />
    );

    expect(markup).toContain("This profile is private.");
    expect(markup).not.toContain("GSECRETWALLET");
    expect(markup).not.toContain("Stellar address");
  });

  it("renders opted-in public profile fields", () => {
    useQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        githubUsername: "octocat",
        profilePublic: true,
        stellarAddress: "GEXAMPLEPUBLICWALLET",
        readiness: "ready",
      },
    });

    const markup = renderToStaticMarkup(<ProfileClient username="octocat" />);

    expect(markup).toContain("@octocat");
    expect(markup).toContain("GEXAMPLEPUBLICWALLET");
    expect(markup).toContain("Payout readiness: ready");
  });
});
