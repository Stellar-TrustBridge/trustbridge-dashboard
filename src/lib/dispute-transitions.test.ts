import { describe, expect, it } from "vitest";

import { isAllowedDisputeTransition } from "./dispute-transitions";

describe("isAllowedDisputeTransition", () => {
  it("allows OPEN -> VALIDATED and OPEN -> REJECTED", () => {
    expect(isAllowedDisputeTransition("OPEN", "VALIDATED")).toBe(true);
    expect(isAllowedDisputeTransition("OPEN", "REJECTED")).toBe(true);
  });

  it("does not allow VALIDATED to move anywhere (including back to OPEN)", () => {
    expect(isAllowedDisputeTransition("VALIDATED", "OPEN")).toBe(false);
    expect(isAllowedDisputeTransition("VALIDATED", "REJECTED")).toBe(false);
    expect(isAllowedDisputeTransition("VALIDATED", "VALIDATED")).toBe(false);
  });

  it("does not allow REJECTED to move anywhere (including back to OPEN)", () => {
    expect(isAllowedDisputeTransition("REJECTED", "OPEN")).toBe(false);
    expect(isAllowedDisputeTransition("REJECTED", "VALIDATED")).toBe(false);
    expect(isAllowedDisputeTransition("REJECTED", "REJECTED")).toBe(false);
  });

  it("returns false for unknown statuses and empty strings", () => {
    expect(isAllowedDisputeTransition("UNKNOWN", "OPEN")).toBe(false);
    expect(isAllowedDisputeTransition("OPEN", "UNKNOWN")).toBe(false);
    expect(isAllowedDisputeTransition("", "OPEN")).toBe(false);
    expect(isAllowedDisputeTransition("OPEN", "")).toBe(false);
    expect(isAllowedDisputeTransition("", "")).toBe(false);
  });

  it("returns false for same-status transitions (OPEN -> OPEN)", () => {
    expect(isAllowedDisputeTransition("OPEN", "OPEN")).toBe(false);
  });
});
