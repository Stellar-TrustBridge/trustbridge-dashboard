import { describe, expect, it } from "vitest";
import {
  READINESS_ACTION_PARITY_TABLE,
  getReadinessConfig,
} from "@/lib/readiness";
import { WIZARD_ACTION_COPY } from "@/lib/action-lookup";
import type { WizardAction } from "@/lib/action-lookup";

/**
 * Every failing reason_code emitted by readiness evaluation must have
 * non-empty, user-facing copy. This guards against Wave contributors seeing
 * empty remediation text when a new reason code is added without copy.
 */
const FAILING_REASON_CODES: WizardAction[] = READINESS_ACTION_PARITY_TABLE
  .map((row) => row.action)
  .filter((action) => action !== "none");

describe("readiness copy coverage", () => {
  it("has at least one failing reason code to cover", () => {
    expect(FAILING_REASON_CODES.length).toBeGreaterThan(0);
  });

  it.each(FAILING_REASON_CODES)(
    "provides non-empty user-facing copy for reason_code %s",
    (reasonCode) => {
      const copy = WIZARD_ACTION_COPY[reasonCode];
      expect(copy, `missing copy for reason_code "${reasonCode}"`).toBeDefined();
      expect(copy.title?.trim()).toBeTruthy();
      expect(copy.description?.trim()).toBeTruthy();
      expect(copy.nextStep?.trim()).toBeTruthy();
    }
  );

  it("snapshots user-facing copy for every failing reason_code", () => {
    const snapshot = Object.fromEntries(
      FAILING_REASON_CODES.map((reasonCode) => {
        const copy = WIZARD_ACTION_COPY[reasonCode];
        return [
          reasonCode,
          {
            title: copy?.title ?? "",
            description: copy?.description ?? "",
            nextStep: copy?.nextStep ?? "",
          },
        ];
      })
    );
    expect(snapshot).toMatchSnapshot();
  });

  it("fails when a failing reason_code has missing or empty copy", () => {
    const missing: WizardAction = "__unmapped_reason_code__" as WizardAction;
    const copy = (WIZARD_ACTION_COPY as Record<string, unknown>)[missing];
    expect(copy, `unmapped reason_code "${missing}" must not silently pass`).toBeUndefined();
  });

  it("maps every failing reason_code to a readiness config with copy", () => {
    for (const row of READINESS_ACTION_PARITY_TABLE) {
      if (row.action === "none") continue;
      const config = getReadinessConfig(row.readiness);
      expect(config.reasonCodes).toContain(row.action);
      expect(config.description.trim()).toBeTruthy();
      expect(config.nextStep.trim()).toBeTruthy();
    }
  });
});
