import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { computeReadiness } from "@/lib/readiness";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: { username: string };
}

export async function GET(_request: Request, { params }: RouteContext) {
  const username = params.username?.trim();
  if (!username) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const user = await prisma.user.findUnique({
    where: { githubUsername: username },
    select: {
      githubUsername: true,
      profilePublic: true,
      registration: {
        select: {
          stellarAddress: true,
          funded: true,
          trustlineReady: true,
          trustlineAuthorized: true,
          xlmBalance: true,
          spendableXlmBalance: true,
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const profile: {
    githubUsername: string;
    profilePublic: boolean;
    stellarAddress?: string;
    readiness?: "ready" | "low_reserve" | "not_ready";
  } = {
    githubUsername: user.githubUsername,
    profilePublic: user.profilePublic,
  };

  if (user.profilePublic && user.registration) {
    profile.stellarAddress = user.registration.stellarAddress;
    profile.readiness = computeReadiness(
      user.registration.funded,
      user.registration.trustlineReady,
      user.registration.xlmBalance,
      {
        authorized: user.registration.trustlineAuthorized,
        spendableBalance: user.registration.spendableXlmBalance,
      }
    );
  }

  return NextResponse.json({ profile });
}
