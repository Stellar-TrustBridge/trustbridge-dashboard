import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, notFoundMock } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique,
    },
  },
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

import PublicProfilePage, { generateMetadata } from "./page";

const PUBLIC_ADDRESS = "GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCDEFGHIJKLMN";

describe("profile/[username] generateMetadata privacy", () => {
  beforeEach(() => {
    findUnique.mockReset();
    notFoundMock.mockClear();
  });

  it("returns generic noindex metadata for invalid usernames", async () => {
    const metadata = await generateMetadata({ params: { username: "bad user!" } });

    expect(metadata.title).toBe("Profile — TrustBridge");
    expect(metadata.description).not.toContain("bad user!");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(metadata)).not.toContain(PUBLIC_ADDRESS);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("returns generic noindex metadata for private profiles", async () => {
    findUnique.mockResolvedValue({
      githubUsername: "octocat",
      registration: {
        profilePublic: false,
        deletedAt: null,
      },
    });

    const metadata = await generateMetadata({ params: { username: "octocat" } });

    expect(metadata.title).toBe("Profile — TrustBridge");
    expect(metadata.description).not.toContain("octocat");
    expect(metadata.description).not.toContain("readiness");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(metadata)).not.toContain(PUBLIC_ADDRESS);
  });

  it("returns generic noindex metadata for unknown users", async () => {
    findUnique.mockResolvedValue(null);

    const metadata = await generateMetadata({ params: { username: "missing" } });

    expect(metadata).toMatchObject({
      title: "Profile — TrustBridge",
      robots: { index: false, follow: false },
    });
    expect(JSON.stringify(metadata)).not.toContain("missing");
  });

  it("returns public metadata without wallet address or readiness leak", async () => {
    findUnique.mockResolvedValue({
      githubUsername: "octocat",
      registration: {
        profilePublic: true,
        deletedAt: null,
      },
    });

    const metadata = await generateMetadata({ params: { username: "octocat" } });

    expect(metadata.title).toContain("@octocat");
    expect(metadata.robots).toBeUndefined();
    expect(JSON.stringify(metadata)).not.toContain(PUBLIC_ADDRESS);
    expect(JSON.stringify(metadata).toLowerCase()).not.toContain("readiness score");
  });
});

describe("PublicProfilePage privacy/404 behavior", () => {
  beforeEach(() => {
    findUnique.mockReset();
    notFoundMock.mockClear();
  });

  it("404s invalid usernames", async () => {
    await expect(PublicProfilePage({ params: { username: "bad user!" } })).rejects.toThrow(
      "NOT_FOUND"
    );
    expect(findUnique).not.toHaveBeenCalled();
    expect(notFoundMock).toHaveBeenCalled();
  });

  it("404s unknown users", async () => {
    findUnique.mockResolvedValue(null);

    await expect(PublicProfilePage({ params: { username: "missing" } })).rejects.toThrow(
      "NOT_FOUND"
    );
    expect(notFoundMock).toHaveBeenCalled();
  });
});
