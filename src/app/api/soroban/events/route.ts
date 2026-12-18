import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";

import { authOptions } from "@/lib/auth";
import {
  INVALID_CURSOR_CODE,
  INVALID_CURSOR_MESSAGE,
  INVALID_CURSOR_REMEDIATION,
  decodeCursor,
  encodeCursor,
} from "@/lib/cursor-pagination";
import { getSorobanEventTimeline } from "@/lib/soroban";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function invalidCursorResponse() {
  return NextResponse.json(
    {
      code: INVALID_CURSOR_CODE,
      message: INVALID_CURSOR_MESSAGE,
      remediation: INVALID_CURSOR_REMEDIATION,
    },
    { status: 400 },
  );
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.isMaintainer) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const searchParams = request.nextUrl.searchParams;
  const rawCursor = searchParams.get("cursor");
  const rawLimit = searchParams.get("limit");

  let offset = 0;
  if (rawCursor !== null) {
    const decoded = decodeCursor(rawCursor);
    if (!decoded || typeof decoded.offset !== "number" || decoded.offset < 0) {
      return invalidCursorResponse();
    }
    offset = decoded.offset;
  }

  let limit = DEFAULT_LIMIT;
  if (rawLimit !== null) {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return invalidCursorResponse();
    }
    limit = Math.min(parsed, MAX_LIMIT);
  }

  const timeline = await getSorobanEventTimeline();
  const events = Array.isArray(timeline) ? timeline : [];
  const page = events.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const nextCursor =
    nextOffset < events.length ? encodeCursor({ offset: nextOffset }) : null;

  return NextResponse.json({
    ...(Array.isArray(timeline) ? {} : timeline),
    events: page,
    nextCursor,
  });
}
