/**
 * Dispute status state machine.
 *
 *   OPEN -> VALIDATED | REJECTED
 *
 * Any other transition (including reopening a VALIDATED/REJECTED case) is
 * rejected with the stable reason code `INVALID_STATUS_TRANSITION` so closed
 * Wave cases cannot reopen without an audit trail.
 */
const ALLOWED_TRANSITIONS: Record<string, ReadonlyArray<string>> = {
  OPEN: ["VALIDATED", "REJECTED"],
  VALIDATED: [],
  REJECTED: [],
};

export function isAllowedDisputeTransition(from: string, to: string): boolean {
  return (ALLOWED_TRANSITIONS[from] ?? []).includes(to);
}
