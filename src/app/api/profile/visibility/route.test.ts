import type { Session } from "next-auth";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/profile/visibility/route";

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      update: vi.fn(),
    },
  },
}));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";

describe("POST /api/profile/visibility", () => {
  it("requires an authenticated user", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);

    const response = await POST(
      new NextRequest("http://localhost/api/profile/visibility", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
        body: JSON.stringify({ profilePublic: true }),
      })
    );

    expect(response.status).toBe(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects malformed visibility values", async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: "user-1" },
      expires: "2099-01-01",
    } satisfies Session);

    const response = await POST(
      new NextRequest("http://localhost/api/profile/visibility", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
        body: JSON.stringify({ profilePublic: "yes" }),
      })
    );

    expect(response.status).toBe(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("persists an explicit public-profile opt-in", async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      user: { id: "user-1" },
      expires: "2099-01-01",
    } satisfies Session);
    vi.mocked(prisma.user.update).mockResolvedValue({
      profilePublic: true,
    } as never);

    const response = await POST(
      new NextRequest("http://localhost/api/profile/visibility", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost" },
        body: JSON.stringify({ profilePublic: true }),
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ profilePublic: true });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user-1" },
        data: { profilePublic: true },
      })
    );
  });
});
