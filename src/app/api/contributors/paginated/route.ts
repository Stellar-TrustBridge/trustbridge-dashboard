import { NextRequest, NextResponse } from "next/server";
import { requireMaintainerSession } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { getRegistryMode } from "@/lib/registry-mode";
import { getContributorsPaginated } from "@/lib/registrations";
import {
  buildInvalidCursorError,
  validatePaginationOptions,
} from "@/lib/cursor-pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Paginated contributors endpoint for infinite scroll.
 * Supports cursor-based pagination to efficiently handle large datasets.
 *
 * Query params:
 * - limit: number of items per page (default: 25, max: 100)
 * - cursor: cursor from previous page's response
 *
 * Invalid/expired cursors return HTTP 400 with the stable invalid-cursor
 * contract (`code: "INVALID_CURSOR"`) from `src/lib/cursor-pagination.ts` —
 * they never silently restart at page 0.
 *
 * Delegates to `getContributorsPaginated` (src/lib/registrations.ts) — the
 * same cursor-pagination logic already used and tested elsewhere — rather
 * than re-implementing cursor handling against Prisma directly here.
 */
export async function GET(request: NextRequest) {
  const session = await requireMaintainerSession();
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const searchParams = request.nextUrl.searchParams;
  const limitParam = searchParams.get("limit");
  const cursor = searchParams.get("cursor") ?? undefined;

  const { invalidCursor } = validatePaginationOptions({ cursor });
  if (invalidCursor) {
    return NextResponse.json(buildInvalidCursorError(), { status: 400 });
  }

  let limit = 25;
  if (limitParam) {
    const parsed = parseInt(limitParam, 10);
    if (!isNaN(parsed) && parsed > 0 && parsed <= 100) {
      limit = parsed;
    }
  }

  let result: Awaited<ReturnType<typeof getContributorsPaginated>>;
  try {
    result = await getContributorsPaginated(cursor, limit);
  } catch (error) {
    // Cursors that pass syntactic validation but fail decoding/lookup
    // (tampered, expired, or wrong-type) must surface the same stable
    // INVALID_CURSOR contract instead of a generic 500.
    if (isInvalidCursorError(error)) {
      return NextResponse.json(buildInvalidCursorError(), { status: 400 });
    }
    throw error;
  }

  const [{ contributors, nextCursor, hasMore }, total] = await Promise.all([
    Promise.resolve(result),
    prisma.registration.count({ where: { deletedAt: null } }),
  ]);

  return NextResponse.json({
    contributors,
    total,
    hasMore,
    nextCursor: nextCursor ?? undefined,
    registryMode: getRegistryMode(),
  });
}

function isInvalidCursorError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  const name = (error as { name?: unknown }).name;
  return (
    code === "INVALID_CURSOR" ||
    name === "InvalidCursorError" ||
    (error instanceof Error && /invalid cursor/i.test(error.message))
  );
}
