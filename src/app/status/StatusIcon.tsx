import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import type { HealthStatus } from "@/lib/health";

const labels: Record<HealthStatus, string> = {
  ok: "Operational",
  degraded: "Degraded",
  error: "Outage",
};

export function StatusIcon({
  status,
  decorative = false,
}: {
  status: HealthStatus;
  decorative?: boolean;
}) {
  const className =
    status === "ok"
      ? "h-4 w-4 text-emerald-500"
      : status === "degraded"
        ? "h-4 w-4 text-amber-500"
        : "h-4 w-4 text-destructive";
  const Icon =
    status === "ok" ? CheckCircle2 : status === "degraded" ? AlertTriangle : XCircle;

  return (
    <Icon
      className={className}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : labels[status]}
      role={decorative ? undefined : "img"}
    />
  );
}
