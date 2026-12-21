import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { POST } from "@/app/api/check/route";

vi.mock("@/lib/horizon", () => ({
  checkStellarAddress: vi.fn(),
}));

import { checkStellarAddress } from "@/lib/horizon";
import { resetRateLimit } from "@/lib/rate-limit";
import type { HorizonCheckResult } from "@/types";

const sameOriginHeaders: Record<string, string> = {
  origin: "http://localhost:3000",
  host: "localhost:3000",
  "content-type": "application/json",
};

function post(body: unknown, headers = sameOriginHeaders) {
  return new NextRequest("http://localhost:3000/api/check", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const readyResult: HorizonCheckResult = {
  funded: true,
  trustline: true,
  trustline_authorized: true,
  verified: true,
  xlm_balance: "20",
  spendable_xlm_balance: "19",
  errors: [],
  readiness: "ready",
};

describe("POST /api/check", () => {
  beforeEach(() => {
    resetRateLimit();
    vi.clearAllMocks();
  });

  it("rejects cross-origin requests before touching Horizon", async () => {
    const response = await POST(
      post(
        { address: "GEXAMPLE" },
        {
          ...sameOriginHeaders,
          origin: "https://evil.example",
        }
      )
    );

    expect(response.status).toBe(403);
    expect(checkStellarAddress).not.toHaveBeenCalled();
  });

  it("returns 400 for a missing address without calling Horizon", async () => {
    const response = await POST(post({ address: "" }));

    expect(response.status).toBe(400);
    expect(checkStellarAddress).not.toHaveBeenCalled();
  });

  it("returns the Horizon result for a same-origin request", async () => {
    vi.mocked(checkStellarAddress).mockResolvedValue(readyResult);

    const response = await POST(post({ address: "GEXAMPLE" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      funded: true,
      trustline: true,
      readiness: "ready",
    });
    expect(checkStellarAddress).toHaveBeenCalledOnce();
  });

  it("returns 429 after the configured request limit", async () => {
    vi.mocked(checkStellarAddress).mockResolvedValue(readyResult);

    for (let request = 0; request < 10; request++) {
      expect((await POST(post({ address: "GEXAMPLE" }))).status).toBe(200);
    }

    const response = await POST(post({ address: "GEXAMPLE" }));

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBeTruthy();
    expect(checkStellarAddress).toHaveBeenCalledTimes(10);
  });

  it("returns 500 when request processing throws", async () => {
    vi.mocked(checkStellarAddress).mockRejectedValue(new Error("boom"));

    const response = await POST(post({ address: "GEXAMPLE" }));

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      errors: ["Failed to check address"],
    });
  });
});
