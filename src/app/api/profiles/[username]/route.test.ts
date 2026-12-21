import { describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/profiles/[username]/route";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";

const registeredProfile = {
  id: "user-1",
  githubId: "123",
  githubUsername: "octocat",
  name: "Octo Cat",
  email: null,
  image: null,
  profilePublic: true,
  accessToken: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  registration: {
    stellarAddress: "GEXAMPLEPUBLICWALLET",
    funded: true,
    trustlineReady: true,
    trustlineAuthorized: true,
    xlmBalance: "20",
    spendableXlmBalance: "19",
  },
};

describe("GET /api/profiles/[username]", () => {
  it("returns public profile fields and the opted-in Stellar address", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(
      registeredProfile as never
    );

    const response = await GET(new Request("http://localhost"), {
      params: { username: "octocat" },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      profile: {
        githubUsername: "octocat",
        profilePublic: true,
        stellarAddress: "GEXAMPLEPUBLICWALLET",
        readiness: "ready",
      },
    });
  });

  it("never returns registration data for a private profile", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      ...registeredProfile,
      profilePublic: false,
    } as never);

    const response = await GET(new Request("http://localhost"), {
      params: { username: "octocat" },
    });

    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toContain('"githubUsername":"octocat"');
    expect(body).not.toContain("GEXAMPLEPUBLICWALLET");
    expect(body).not.toContain("readiness");
  });

  it("returns 404 for an unknown profile", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    const response = await GET(new Request("http://localhost"), {
      params: { username: "missing-user" },
    });

    expect(response.status).toBe(404);
  });
});
