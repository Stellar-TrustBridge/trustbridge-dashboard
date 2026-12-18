export const INVALID_CURSOR_CODE = "INVALID_CURSOR";
export const INVALID_CURSOR_MESSAGE = "Invalid pagination cursor";
export const INVALID_CURSOR_REMEDIATION =
  "Restart pagination from the first page without a cursor, or use the nextCursor returned by the previous response.";

export type CursorErrorBody = {
  error: {
    code: typeof INVALID_CURSOR_CODE;
    message: typeof INVALID_CURSOR_MESSAGE;
    remediation: typeof INVALID_CURSOR_REMEDIATION;
  };
};

export function invalidCursorBody(): CursorErrorBody {
  return {
    error: {
      code: INVALID_CURSOR_CODE,
      message: INVALID_CURSOR_MESSAGE,
      remediation: INVALID_CURSOR_REMEDIATION,
    },
  };
}

export type CursorPayload = {
  /** Opaque sort key of the last item on the previous page. */
  after: string;
  /** Optional expiry (epoch ms) so stale cursors are rejected. */
  exp?: number;
  /** Resource type the cursor was minted for; mismatches are rejected. */
  type?: string;
};

export type DecodeCursorResult =
  | { ok: true; payload: CursorPayload }
  | { ok: false; reason: "malformed" | "expired" | "wrong_type" };

function base64UrlEncode(input: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(input, "utf8")
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }
  return btoa(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded + pad, "base64").toString("utf8");
  }
  return atob(padded + pad);
}

export function encodeCursor(payload: CursorPayload): string {
  return base64UrlEncode(JSON.stringify(payload));
}

export function decodeCursor(
  raw: string | null | undefined,
  expectedType?: string,
  now: number = Date.now(),
): DecodeCursorResult {
  if (!raw || typeof raw !== "string") {
    return { ok: false, reason: "malformed" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(base64UrlDecode(raw));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, reason: "malformed" };
  }
  const candidate = parsed as Partial<CursorPayload>;
  if (typeof candidate.after !== "string" || candidate.after.length === 0) {
    return { ok: false, reason: "malformed" };
  }
  if (candidate.exp !== undefined) {
    if (typeof candidate.exp !== "number" || !Number.isFinite(candidate.exp)) {
      return { ok: false, reason: "malformed" };
    }
    if (candidate.exp <= now) {
      return { ok: false, reason: "expired" };
    }
  }
  if (expectedType !== undefined && candidate.type !== expectedType) {
    return { ok: false, reason: "wrong_type" };
  }
  return { ok: true, payload: candidate as CursorPayload };
}
