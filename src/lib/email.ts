import "server-only";

export interface EmailAttachment {
  filename: string;
  content: string;
  contentType?: string;
}
import { createHash } from "node:crypto";

import enMessages from "../../public/locales/en.json";
import esMessages from "../../public/locales/es.json";
import ptMessages from "../../public/locales/pt.json";
import { resolveLocale, type SupportedLocale } from "@/lib/i18n-config";
import { withRetry } from "@/lib/retry";
import { recordAuditLog } from "@/lib/audit";

const EMAIL_MESSAGES: Record<SupportedLocale, typeof enMessages.email> = {
  en: enMessages.email,
  es: esMessages.email,
  pt: ptMessages.email,
};

export interface LocalizedEmailTemplate {
  subject: string;
  body: string;
}

export interface InviteEmailDetails {
  inviteCode: string;
  recipientName?: string;
  expiresAt?: Date | string | null;
  locale?: string;
}

export interface BanEmailDetails {
  githubUsername: string;
  reason: string;
  locale?: string;
}

export interface EmailNotification {
  to: string;
  subject: string;
  body: string;
  recipientName?: string;
  idempotencyScope?: string;
  attachments?: EmailAttachment[];
}

export interface NotReadyNotification extends EmailNotification {
  contributorUsername: string;
  reason: "unfunded" | "no_trustline" | "low_reserve";
  lastCheckedAt?: Date;
}

/**
 * A single dispute that has breached its SLA window. Only non-PII fields
 * (id, age, deep link) are carried so the digest never leaks contributor
 * identity beyond the existing masking policy.
 */
export interface DisputeSlaBreachItem {
  disputeId: string;
  ageHours: number;
  slaHours: number;
  deepLink: string;
}

export interface DisputeSlaBreachDigestDetails {
  breaches: DisputeSlaBreachItem[];
  totalOpenDisputes?: number;
  generatedAt?: Date | string | null;
  locale?: string;
}

export function buildInviteEmail(
  details: InviteEmailDetails
): LocalizedEmailTemplate {
  const locale = resolveLocale(
    typeof details.locale === "string" ? details.locale : undefined
  );
  const messages = EMAIL_MESSAGES[locale].invite;
  const inviteCode = details.inviteCode.trim();
  if (!inviteCode) throw new Error("Invite code is required");

  const recipientName = details.recipientName?.trim() || messages.greetingFallback;
  const expiryDate = formatEmailDate(details.expiresAt, locale);
  const registrationUrl = getRegistrationUrl();

  return {
    subject: messages.subject,
    body: `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#212529;">
  <h2>${messages.heading}</h2>
  <p>${interpolateEmailText(messages.greeting, { recipientName })}</p>
  <p>${messages.codeLabel}: <strong><code>${escapeHtml(inviteCode)}</code></strong></p>
  <p>${expiryDate ? interpolateEmailText(messages.expires, { date: expiryDate }) : messages.noExpiry}</p>
  <p>${messages.instructions}</p>
  <p><a href="${escapeHtml(registrationUrl)}">${messages.action}</a></p>
</div>`.trim(),
  };
}

export function buildBanEmail(details: BanEmailDetails): LocalizedEmailTemplate {
  const locale = resolveLocale(
    typeof details.locale === "string" ? details.locale : undefined
  );
  const messages = EMAIL_MESSAGES[locale].ban;
  const githubUsername = details.githubUsername.trim();
  const reason = details.reason.trim();
  if (!githubUsername) throw new Error("GitHub username is required");
  if (!reason) throw new Error("Ban reason is required");

  return {
    subject: messages.subject,
    body: `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#212529;">
  <h2>${messages.heading}</h2>
  <p>${interpolateEmailText(messages.greeting, { githubUsername })}</p>
  <p><strong>${messages.reasonLabel}:</strong> ${escapeHtml(reason)}</p>
  <p>${messages.nextSteps}</p>
</div>`.trim(),
  };
}

export const SUPPORTED_NUDGE_LOCALES: readonly SupportedLocale[] = ["en", "es", "pt"];

export type NudgeReason = "unfunded" | "no_trustline" | "low_reserve";

const NUDGE_REASONS: readonly NudgeReason[] = ["unfunded", "no_trustline", "low_reserve"];

/** BCP-47-ish tag: a 2-3 letter language plus optional region/script subtags. */
const LOCALE_TAG_PATTERN = /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*$/;

/**
 * Resolve a requested nudge locale (e.g. `es-MX`, `PT-br`) to a supported
 * locale, falling back to English for missing or unsupported values.
 * Throws `Invalid locale` for malformed input so callers fail loudly.
 */
export function resolveNudgeLocale(requested: string | null | undefined): SupportedLocale {
  if (requested === undefined || requested === null) return "en";
  const trimmed = requested.trim();
  if (trimmed === "") return "en";
  if (trimmed.length > 35 || !LOCALE_TAG_PATTERN.test(trimmed)) {
    throw new Error("Invalid locale");
  }
  const base = trimmed.split(/[-_]/)[0].toLowerCase();
  return (SUPPORTED_NUDGE_LOCALES as readonly string[]).includes(base)
    ? (base as SupportedLocale)
    : "en";
}

export interface NudgeEmailDetails {
  githubUsername: string;
  reason: NudgeReason;
  /** Requested locale; falls back to English when missing/unsupported. */
  locale?: string;
}

export interface ResolvedNudgeTemplate {
  /** Locale actually used (after fallback). */
  locale: SupportedLocale;
  /** True when the requested locale was not supported and English was used. */
  fallback: boolean;
  subject: string;
  body: string;
}

/**
 * Localized "registration not ready" nudge for maintainers (Issue #778).
 * Message bundles live under `email.nudge` in `public/locales/*.json`.
 */
export function buildNudgeEmail(details: NudgeEmailDetails): ResolvedNudgeTemplate {
  if (!NUDGE_REASONS.includes(details.reason)) {
    throw new Error(`Unknown nudge reason: ${String(details.reason)}`);
  }
  const locale = resolveNudgeLocale(details.locale);
  const requested = details.locale?.trim().split(/[-_]/)[0].toLowerCase();
  const fallback = Boolean(requested) && requested !== locale;

  const messages = EMAIL_MESSAGES[locale].nudge;
  // interpolateEmailText HTML-escapes the values it substitutes.
  const vars = { githubUsername: details.githubUsername };
  const dashboardUrl = escapeHtml(
    `${process.env.NEXTAUTH_URL || "https://trustbridge.dev"}/dashboard`
  );
  const link = `<a href="${dashboardUrl}">${escapeHtml(messages.dashboardLink)}</a>`;

  return {
    locale,
    fallback,
    subject: messages.subject.replace("{githubUsername}", details.githubUsername),
    body: `
<h2>${interpolateEmailText(messages.heading, vars)}</h2>
<p>${interpolateEmailText(messages.intro, vars)}</p>
<p><strong>${messages.reasonLabel}:</strong> ${messages.reasons[details.reason]}</p>
<p>${messages.nextSteps}</p>
<p>${escapeHtml(messages.dashboard).replace("{link}", link)}</p>
    `.trim(),
  };
}

/**
 * Builds the maintainer digest section listing disputes that have breached
 * their SLA. Renders counts plus deep links only — no contributor PII.
 */
export function buildDisputeSlaBreachDigest(
  details: DisputeSlaBreachDigestDetails
): LocalizedEmailTemplate {
  const breaches = Array.isArray(details.breaches) ? details.breaches : [];
  const count = breaches.length;
  const generatedAt = formatEmailDate(details.generatedAt, "en");

  const subject =
    count > 0
      ? `[TrustBridge] ${count} dispute${count === 1 ? "" : "s"} past SLA`
      : "[TrustBridge] No disputes past SLA";

  const rows = breaches
    .map((item) => {
      const age = Number.isFinite(item.ageHours)
        ? Math.max(0, Math.round(item.ageHours))
        : 0;
      const sla = Number.isFinite(item.slaHours)
        ? Math.max(0, Math.round(item.slaHours))
        : 0;
      return `    <tr>
      <td style="padding:4px 8px;border-bottom:1px solid #dee2e6;"><a href="${escapeHtml(item.deepLink)}">${escapeHtml(item.disputeId)}</a></td>
      <td style="padding:4px 8px;border-bottom:1px solid #dee2e6;">${age}h</td>
      <td style="padding:4px 8px;border-bottom:1px solid #dee2e6;">${sla}h</td>
    </tr>`;
    })
    .join("\n");

  const summary =
    count > 0
      ? `<p><strong>${count}</strong> dispute${count === 1 ? "" : "s"} exceeded the SLA window${
          typeof details.totalOpenDisputes === "number"
            ? ` (out of ${details.totalOpenDisputes} open)`
            : ""
        }.</p>`
      : `<p>No disputes are currently past their SLA window.</p>`;

  const table =
    count > 0
      ? `  <table style="border-collapse:collapse;width:100%;font-size:14px;">
    <thead>
      <tr>
        <th style="text-align:left;padding:4px 8px;border-bottom:2px solid #adb5bd;">Dispute</th>
        <th style="text-align:left;padding:4px 8px;border-bottom:2px solid #adb5bd;">Age</th>
        <th style="text-align:left;padding:4px 8px;border-bottom:2px solid #adb5bd;">SLA</th>
      </tr>
    </thead>
    <tbody>
${rows}
    </tbody>
  </table>`
      : "";

  return {
    subject,
    body: `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#212529;">
  <h2>Dispute SLA breaches</h2>
  ${summary}
${table}
  ${generatedAt ? `<p style="color:#6c757d;font-size:12px;">Generated ${escapeHtml(generatedAt)}</p>` : ""}
</div>`.trim(),
  };
}

function formatEmailDate(
  value: Date | string | null | undefined,
  locale: SupportedLocale
): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
}

function getRegistrationUrl(): string {
  try {
    const url = new URL(
      "/register",
      process.env.NEXTAUTH_URL?.trim() || "https://trustbridge.dev"
    );
    if (url.protocol === "https:" || url.hostname === "localhost") {
      return url.toString();
    }
  } catch {
    // Fall back to the canonical registration page for malformed configuration.
  }
  return "https://trustbridge.dev/register";
}

function interpolateEmailText(
  template: string,
  values: Record<string, string>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    escapeHtml(values[key] ?? "")
  );
}

/**
 * Maximum number of send attempts (including the first).
 * Configurable via EMAIL_MAX_ATTEMPTS env var, capped at 5.
 */
function getMaxAttempts(): number {
  const raw = Number.parseInt(process.env.EMAIL_MAX_ATTEMPTS ?? "3", 10);
  return Math.min(Math.max(1, Number.isFinite(raw) ? raw : 3), 5);
}

/**
 * Deterministic idempotency key derived from recipient + subject.
 * Prevents duplicate emails when Resend retries a 429 and the first
 * request actually succeeded (network timeout, etc.).
 */
function buildIdempotencyKey(
  to: string,
  subject: string,
  scope?: string
): string {
  const payload = scope ? `${to}:${subject}:${scope}` : `${to}:${subject}`;
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

/**
 * Send an email via the configured provider.
 *
 * `EMAIL_SERVICE` selects the provider (`resend` or `console`). When unset,
 * Resend is used if `RESEND_API_KEY` is configured, otherwise the console
 * provider logs the message (local development).
 */
export async function sendEmailNotification(
  notification: EmailNotification
): Promise<boolean> {
  const configured = process.env.EMAIL_SERVICE?.trim().toLowerCase();
  const service = configured || (process.env.RESEND_API_KEY ? "resend" : "console");

  if (service === "resend") {
    return sendViaResend(notification);
  }
  if (service !== "console") {
    console.warn(`Unknown EMAIL_SERVICE: ${service}, falling back to console`);
  }
  return sendViaConsole(notification);
}

async function sendViaConsole(notification: EmailNotification): Promise<boolean> {
  console.log(`[EMAIL] To: ${notification.to}`);
  console.log(`[EMAIL] Subject: ${notification.subject}`);
  console.log(`[EMAIL] Body:\n${notification.body}`);
  if (notification.attachments && notification.attachments.length > 0) {
    console.log(
      `[EMAIL] Attachments: ${notification.attachments
        .map((a) => `${a.filename} (${a.content.length} bytes)`)
        .join(", ")}`
    );
  }
  return true;
}

async function sendViaResend(notification: EmailNotification): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY not configured; skipping send");
    return false;
  }

  const idempotencyKey = buildIdempotencyKey(
    notification.to,
    notification.subject,
    notification.idempotencyScope
  );

  try {
    await withRetry(
      async () => {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "TrustBridge <noreply@trustbridge.dev>",
            to: notification.to,
            subject: notification.subject,
            html: notification.body,
            attachments: notification.attachments,
          }),
        });

        if (!response.ok) {
          throw new Error(`Resend responded with ${response.status}`);
        }
      },
      { attempts: getMaxAttempts() }
    );

    await recordAuditLog({
      action: "email.sent",
      metadata: { subject: notification.subject, scope: notification.idempotencyScope },
    });
    return true;
  } catch (error) {
    console.error("[email] Failed to send notification", error);
    return false;
  }
}

export interface DigestEmailDetails {
  /** "daily" or "weekly" — controls subject framing in the body. */
  cadence: "daily" | "weekly";
  totalContributors: number;
  readyCount: number;
  lowReserveCount: number;
  notReadyCount: number;
  /**
   * Per-contributor list. Only present when `DIGEST_INCLUDE_FULL_LIST=true`.
   * When absent the email contains counts + dashboard link only (privacy default).
   */
  notReadyList?: Array<{
    githubUsername: string;
    reason: "unfunded" | "no_trustline" | "low_reserve";
  }>;
  slaBreachCount?: number;
  slaBreachList?: Array<{
    disputeId: string;
    url: string;
    ageHours: number;
  }>;
  generatedAt?: string;
  orgTimezone?: string;
}

const DIGEST_REASON_LABELS: Record<string, string> = {
  unfunded: "Account not funded with XLM",
  no_trustline: "USDC trustline not established",
  low_reserve: "Insufficient spendable XLM balance",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const escapeDigestHtml = escapeHtml;

/**
 * Build the HTML body for the scheduled not-ready contributor digest.
 *
 * Privacy default: sends aggregate counts + a direct link to the dashboard.
 * No contributor usernames, Stellar addresses, or emails appear unless
 * `notReadyList` is explicitly provided (opt-in via DIGEST_INCLUDE_FULL_LIST).
 */
export function buildDigestEmailBody(details: DigestEmailDetails): string {
  const generatedAt = details.generatedAt ?? new Date().toISOString();
  const dashboardUrl =
    (process.env.NEXTAUTH_URL?.trim() || "https://trustbridge.dev") +
    "/dashboard";

  const cadenceLabel = details.cadence === "weekly" ? "Weekly" : "Daily";
  const notReadyTotal = details.notReadyCount + details.lowReserveCount;

  const readyPercent =
    details.totalContributors > 0
      ? Math.round((details.readyCount / details.totalContributors) * 100)
      : 0;

  const alertBanner =
    notReadyTotal > 0
      ? `<div style="background:#fff3cd;border:1px solid #ffeeba;color:#856404;padding:12px 16px;border-radius:4px;margin-bottom:20px;">
  <strong>⚠️ Action required:</strong> ${notReadyTotal} contributor${notReadyTotal === 1 ? "" : "s"} cannot receive a Wave payout yet.
  Visit the <a href="${dashboardUrl}" style="color:#856404;">maintainer dashboard</a> to review and resolve.
</div>`
      : `<div style="background:#d4edda;border:1px solid #c3e6cb;color:#155724;padding:12px 16px;border-radius:4px;margin-bottom:20px;">
  <strong>✅ All contributors are ready</strong> for Wave payout as of this digest.
</div>`;

  const statsTable = `
<table style="border-collapse:collapse;width:100%;max-width:500px;margin-bottom:20px;">
  <thead>
    <tr style="background:#f8f9fa;">
      <th style="padding:8px 12px;border:1px solid #dee2e6;text-align:left;">Status</th>
      <th style="padding:8px 12px;border:1px solid #dee2e6;text-align:right;">Count</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding:8px 12px;border:1px solid #dee2e6;">Total contributors</td>
      <td style="padding:8px 12px;border:1px solid #dee2e6;text-align:right;">${details.totalContributors}</td>
    </tr>
    <tr style="background:#f8f9fa;">
      <td style="padding:8px 12px;border:1px solid #dee2e6;">✅ Ready for payout</td>
      <td style="padding:8px 12px;border:1px solid #dee2e6;text-align:right;">${details.readyCount} (${readyPercent}%)</td>
    </tr>
    <tr>
      <td style="padding:8px 12px;border:1px solid #dee2e6;">⚠️ Low reserve</td>
      <td style="padding:8px 12px;border:1px solid #dee2e6;text-align:right;">${details.lowReserveCount}</td>
    </tr>
    <tr style="background:#f8f9fa;">
      <td style="padding:8px 12px;border:1px solid #dee2e6;">❌ Not ready</td>
      <td style="padding:8px 12px;border:1px solid #dee2e6;text-align:right;">${details.notReadyCount}</td>
    </tr>
  </tbody>
</table>`.trim();

  let fullListSection = "";
  if (details.notReadyList && details.notReadyList.length > 0) {
    const rows = details.notReadyList
      .map(
        (entry, i) =>
          `<tr${i % 2 === 0 ? "" : ' style="background:#f8f9fa;"'}>
        <td style="padding:6px 12px;border:1px solid #dee2e6;font-family:monospace;">@${escapeDigestHtml(entry.githubUsername)}</td>
        <td style="padding:6px 12px;border:1px solid #dee2e6;">${escapeDigestHtml(DIGEST_REASON_LABELS[entry.reason] ?? entry.reason)}</td>
      </tr>`
      )
      .join("\n");

    fullListSection = `
<h3 style="font-size:14px;margin-top:24px;margin-bottom:8px;">Not-ready contributors (${details.notReadyList.length})</h3>
<table style="border-collapse:collapse;width:100%;max-width:600px;font-size:13px;">
  <thead>
    <tr style="background:#f8f9fa;">
      <th style="padding:6px 12px;border:1px solid #dee2e6;text-align:left;">Contributor</th>
      <th style="padding:6px 12px;border:1px solid #dee2e6;text-align:left;">Reason</th>
    </tr>
  </thead>
  <tbody>
    ${rows}
  </tbody>
</table>
<p style="font-size:12px;color:#6c757d;margin-top:8px;">
  This list is included because <code>DIGEST_INCLUDE_FULL_LIST=true</code> is set.
  Remove that setting to send counts-only digests.
</p>`.trim();
  }

  return `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:640px;margin:0 auto;color:#212529;">
  <h2 style="margin-bottom:4px;">${cadenceLabel} Contributor Readiness Digest</h2>
  <p style="color:#6c757d;font-size:13px;margin-top:0;margin-bottom:20px;">
    Generated ${escapeDigestHtml(generatedAt)} · TrustBridge Dashboard
  </p>
  ${alertBanner}
  ${statsTable}
  ${fullListSection}
  <p style="margin-top:24px;">
    <a href="${dashboardUrl}" style="display:inline-block;background:#3E1BDB;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none;font-weight:600;">
      Open maintainer dashboard →
    </a>
  </p>
  <hr style="border:none;border-top:1px solid #dee2e6;margin:24px 0;" />
  <p style="font-size:12px;color:#6c757d;">
    You are receiving this digest because your address is configured as DIGEST_EMAIL (or TREASURY_EXPORT_EMAIL).
    To unsubscribe, remove your address from the environment variable.
  </p>
</div>`.trim();
}


// ---------------------------------------------------------------------------
// Restored from 419cd89: dropped by the #735 conflict resolution (ca39e25).
// ---------------------------------------------------------------------------

export function buildNotReadyEmailBody(
  contributorUsername: string,
  reason: NudgeReason,
  locale?: string
): string {
  return buildNudgeEmail({ githubUsername: contributorUsername, reason, locale }).body;
}

export interface TreasuryExportEmailDetails {
  totalContributors: number;
  readyCount: number;
  lowReserveCount?: number;
  notReadyCount?: number;
  staleCount?: number;
  filename: string;
  exportedAt?: string;
}

export function buildTreasuryExportEmailBody(
  details: TreasuryExportEmailDetails
): string {
  const exportedAt = details.exportedAt ?? new Date().toISOString();
  const readyPercent =
    details.totalContributors > 0
      ? Math.round((details.readyCount / details.totalContributors) * 100)
      : 0;

  const staleWarning =
    details.staleCount && details.staleCount > 0
      ? `<div style="background:#fff3cd;border:1px solid #ffeeba;color:#856404;padding:12px;border-radius:4px;margin-bottom:16px;">
<strong>⚠️ Stale Data Warning:</strong> ${details.staleCount} of ${details.totalContributors} contributor records have not been verified within the configured freshness window.
</div>`
      : "";

  return `
<h2>Nightly Treasury Contributor Export</h2>
<p>The automated nightly contributor export has completed successfully for Wave payout preparation.</p>
${staleWarning}
<table style="border-collapse:collapse;width:100%;max-width:500px;margin-bottom:16px;">
  <tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Exported At:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;">${exportedAt}</td></tr>
  <tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Total Contributors:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;">${details.totalContributors}</td></tr>
  <tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Ready for Payout:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;">${details.readyCount} (${readyPercent}%)</td></tr>
  ${
    details.lowReserveCount !== undefined
      ? `<tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Low Reserve:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;">${details.lowReserveCount}</td></tr>`
      : ""
  }
  ${
    details.notReadyCount !== undefined
      ? `<tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Not Ready:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;">${details.notReadyCount}</td></tr>`
      : ""
  }
  <tr><td style="padding:8px;border-bottom:1px solid #ddd;"><strong>Attached File:</strong></td><td style="padding:8px;border-bottom:1px solid #ddd;"><code>${details.filename}</code></td></tr>
</table>
<p>The full CSV dataset with current Horizon verification details is attached to this email.</p>
<p>Visit the <a href="${process.env.NEXTAUTH_URL || "https://trustbridge.dev"}/dashboard">maintainer dashboard</a> to review individual contributor records.</p>
  `.trim();
}
