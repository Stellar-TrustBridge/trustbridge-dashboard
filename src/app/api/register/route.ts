import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { recordAuditLog } from "@/lib/audit";
import { authOptions } from "@/lib/auth";
import { DEFAULT_ASSET } from "@/lib/constants";
import { assertSameOrigin } from "@/lib/csrf";
import { checkStellarAddress } from "@/lib/horizon";
import { prisma } from "@/lib/prisma";
import {
  buildWalletProofInfo,
  buildHorizonDebugInfo,
} from "@/lib/registration-insights";
import { validateRegistrationInput } from "@/lib/register-validation";
import { computeReadiness } from "@/lib/readiness";
import { OnboardingChecklistState, parseChecklistState } from "@/types";
import { captureException } from "@/lib/sentry";
import { mirrorRegistrationToSoroban } from "@/lib/soroban-register";
import { recordInitialAddress, recordAddressChange } from "@/lib/address-history";
import { enforceFreezeWindowGuard } from "@/lib/freeze-window";
import { evaluateAndAuditAddressChangeAnomaly } from "@/lib/address-anomaly";
import { isUserBanned } from "@/lib/ban-service";
import { walletClaimConflictBody } from "@/lib/contributors";
import {
  trackServerRegistrationCreated,
  trackServerRegistrationUpdated,
} from "@/lib/analytics";
import {
  checkRateLimit,
  buildRateLimitHeaders,
  extractClientIp,
  ROUTE_BUDGETS,
} from "@/lib/rate-limit";
import { invalidateContributorListCaches } from "@/lib/cache-tags";
import { invalidateDashboardStatsCache } from "@/lib/registrations";
import { findInviteByCode, markInviteUsed } from "@/lib/invite-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Machine-readable failure reasons for `POST /api/register`.
 *
 * The client rolls an optimistic save back differently depending on *why* the
 * server said no: a taken address means keep the form, show the conflict, and
 * let the contributor try another wallet; an expired session means the whole
 * page is stale and re-authenticating is the only useful next step. Matching
 * on the human-readable `error` string to tell those apart would break the
 * moment someone reworded it, so the reason travels as a stable code
 * alongside the message.
 *
 * `error` is unchanged and stays the string a human reads.
 *
 * Module-local: route modules may only export handlers, so this is not
 * exported (Next.js route-type validation rejects extra exports).
 */
const REGISTER_ERROR_CODES = {
  /** Not signed in, or the session expired mid-form. */
  unauthorized: "UNAUTHORIZED",
  /** Request failed the same-origin check. */
  forbiddenOrigin: "FORBIDDEN_ORIGIN",
  /** Address is missing or is not a well-formed G-address. */
  validationFailed: "VALIDATION_FAILED",
  /** The unique constraint on `Registration.stellarAddress` rejected it. */
  addressTaken: "ADDRESS_TAKEN",
  /** Invite code was not found. */
  inviteNotFound: "INVITE_NOT_FOUND",
  /** Invite code was already redeemed. */
  inviteUsed: "INVITE_USED",
  /** Invite code has expired. */
  inviteExpired: "INVITE_EXPIRED",
  /** Invite code was revoked. */
  inviteRevoked: "INVITE_REVOKED",
  /** Anything else — the cause stays in Sentry, not in the response. */
  serverError: "SERVER_ERROR",
} as const;

export type RegisterErrorCode =
  (typeof REGISTER_ERROR_CODES)[keyof typeof REGISTER_ERROR_CODES];

/**
 * Is this Prisma's unique-constraint error for `Registration.stellarAddress`?
 *
 * Matched structurally (`code === "P2002"` plus the offending target) rather
 * than by message text, which Prisma is free to reword between versions.
 */
function isUniqueAddressViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (candidate.code !== "P2002") return false;

  const target = candidate.meta?.target;
  if (typeof target === "string") return target.includes("stellarAddress");
  if (Array.isArray(target)) return target.includes("stellarAddress");
  // P2002 with no usable target: still a uniqueness conflict, and the only
  // unique column this route writes is the address.
  return true;
}

export async function POST(request: NextRequest) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;

  // Validated Stellar address for this request. Assigned inside `try` after
  // input validation; read by the racing-writer handler in `catch`.
  let stellarAddress = "";

  // Per-IP rate limit — mirrors the pattern used by POST /api/check.
  // Contributors registering an address rarely need more than a handful of
  // saves per minute; the limit protects Horizon and the database from
  // automated hammering without affecting normal usage.
  const clientIp = extractClientIp(request);
  const rateLimit = checkRateLimit(clientIp, ROUTE_BUDGETS.register);
  const rateLimitHeaders = buildRateLimitHeaders(rateLimit, ROUTE_BUDGETS.register.maxRequests);

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later.", code: REGISTER_ERROR_CODES.serverError },
      { status: 429, headers: { ...rateLimitHeaders } }
    );
  }

  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized", code: REGISTER_ERROR_CODES.unauthorized },
      { status: 401 }
    );
  }

  // Check if contributor is banned
  const banStatus = await isUserBanned(
    session.user.id,
    session.user.githubUsername ?? null
  );
  if (banStatus.banned) {
    return NextResponse.json(
      {
        error: `Account is suspended from registration: ${banStatus.reason}`,
        code: "USER_BANNED",
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as { stellarAddress?: string; inviteCode?: string };

    // Validate input
    const validationErrors = validateRegistrationInput(body);
    if (validationErrors.length > 0) {
      return NextResponse.json(
        {
          error: validationErrors[0].message,
          code: REGISTER_ERROR_CODES.validationFailed,
          validationErrors,
        },
        { status: 400 }
      );
    }

    // Hoisted for the racing-writer handler in `catch` below, which needs the
    // validated address even when the upsert throws.
    stellarAddress = body.stellarAddress!.trim();

    // Invite redemption: when a code is supplied, reject unknown, used,
    // expired, or revoked invites with stable reason codes before any
    // registration state is written.
    const inviteCode =
      typeof body.inviteCode === "string" ? body.inviteCode.trim() : "";
    let inviteId: string | null = null;
    if (inviteCode.length > 0) {
      const inviteResult = await findInviteByCode(inviteCode);
      if (!inviteResult.ok) {
        const statusByReason: Record<string, number> = {
          INVITE_NOT_FOUND: 404,
          INVITE_USED: 409,
          INVITE_EXPIRED: 410,
          INVITE_REVOKED: 403,
        };
        return NextResponse.json(
          {
            error: inviteResult.error,
            code: inviteResult.code,
          },
          { status: statusByReason[inviteResult.code] ?? 400 }
        );
      }
      inviteId = inviteResult.invite.id;
    }

    const existing = await prisma.registration.findFirst({
      where: { stellarAddress },
      orderBy: { createdAt: "desc" },
    });

    const userRegistration = await prisma.registration.findUnique({
      where: { userId: session.user.id },
    });
    const activeUserRegistration =
      userRegistration && !userRegistration.deletedAt
        ? userRegistration
        : null;

    if (existing && existing.userId !== session.user.id) {
      await Promise.all([
        prisma.registrationConflict.create({
          data: {
            attemptedAddress: stellarAddress,
            attemptedUserId: session.user.id,
            existingUserId: existing.userId,
          },
        }),
        recordAuditLog({
          action: "registration.conflict",
          actorId: session.user.id,
          targetId: existing.id,
          metadata: { attemptedAddress: stellarAddress },
        }),
      ]);
      return NextResponse.json(
        walletClaimConflictBody(),
        { status: 409 }
      );
    }

    // Freeze-window guard: reject address changes while a freeze window is
    // active so operators can pause payouts without partial state.
    if (activeUserRegistration && activeUserRegistration.stellarAddress !== stellarAddress) {
      const freezeResponse = await enforceFreezeWindowGuard({
        userId: session.user.id,
        previousAddress: activeUserRegistration.stellarAddress,
        nextAddress: stellarAddress,
      });
      if (freezeResponse) return freezeResponse;
    }

    const checklistState: OnboardingChecklistState = parseChecklistState(
      body as Record<string, unknown>
    );

    const readiness = computeReadiness({
      stellarAddress,
      checklistState,
    });

    const walletProof = buildWalletProofInfo(stellarAddress);
    const horizonDebug = buildHorizonDebugInfo(stellarAddress);

    const registration = await prisma.registration.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        stellarAddress,
        asset: DEFAULT_ASSET,
        readinessScore: readiness.score,
        readinessLevel: readiness.level,
        checklistState: checklistState as unknown as object,
        walletProof: walletProof as unknown as object,
        horizonDebug: horizonDebug as unknown as object,
        inviteId,
      },
      update: {
        stellarAddress,
        readinessScore: readiness.score,
        readinessLevel: readiness.level,
        checklistState: checklistState as unknown as object,
        walletProof: walletProof as unknown as object,
        horizonDebug: horizonDebug as unknown as object,
        deletedAt: null,
      },
    });

    if (inviteId) {
      await markInviteUsed(inviteId, session.user.id);
    }

    if (activeUserRegistration && activeUserRegistration.stellarAddress !== stellarAddress) {
      await recordAddressChange({
        userId: session.user.id,
        previousAddress: activeUserRegistration.stellarAddress,
        nextAddress: stellarAddress,
      });
      await evaluateAndAuditAddressChangeAnomaly({
        userId: session.user.id,
        previousAddress: activeUserRegistration.stellarAddress,
        nextAddress: stellarAddress,
      });
    } else if (!activeUserRegistration) {
      await recordInitialAddress({
        userId: session.user.id,
        address: stellarAddress,
      });
    }

    await mirrorRegistrationToSoroban({
      userId: session.user.id,
      stellarAddress,
      registrationId: registration.id,
    });

    if (activeUserRegistration) {
      trackServerRegistrationUpdated(session.user.id, registration.id);
    } else {
      trackServerRegistrationCreated(session.user.id, registration.id);
    }

    // Stats counts must reflect this write immediately rather than waiting
    // out STATS_CACHE_TTL_MS.
    invalidateDashboardStatsCache();
    invalidateContributorListCaches();

    return NextResponse.json(
      {
        registration,
        readiness,
        walletProof,
        horizonDebug,
      },
      { status: activeUserRegistration ? 200 : 201, headers: { ...rateLimitHeaders } }
    );
  } catch (error) {
    if (isUniqueAddressViolation(error)) {
      return NextResponse.json(
        {
          error: "This Stellar address is already registered.",
          code: REGISTER_ERROR_CODES.addressTaken,
        },
        { status: 409 }
      );
    }

    captureException(error, {
      tags: { route: "POST /api/register" },
      extra: { stellarAddress },
    });

    return NextResponse.json(
      { error: "Failed to save registration.", code: REGISTER_ERROR_CODES.serverError },
      { status: 500 }
    );
  }
}
