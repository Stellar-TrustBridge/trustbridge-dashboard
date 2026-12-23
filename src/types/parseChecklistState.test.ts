import { describe, expect, it } from "vitest";

import { parseChecklistState } from "@/types";

describe("parseChecklistState", () => {
  it("returns a typed state for valid persisted checklist JSON", () => {
    expect(
      parseChecklistState({
        stellarAccountCreated: true,
        usdcTrustlineAdded: false,
        addressRegistered: true,
        readinessConfirmed: false,
      })
    ).toEqual({
      stellarAccountCreated: true,
      usdcTrustlineAdded: false,
      addressRegistered: true,
      readinessConfirmed: false,
    });
  });

  it("returns a safe default for null and undefined", () => {
    expect(parseChecklistState(null)).toEqual({});
    expect(parseChecklistState(undefined)).toEqual({});
  });

  it("returns a safe default for arrays and non-object values", () => {
    expect(parseChecklistState([])).toEqual({});
    expect(parseChecklistState(["stellarAccountCreated"])).toEqual({});
    expect(parseChecklistState("true")).toEqual({});
    expect(parseChecklistState(42)).toEqual({});
  });

  it("drops unknown keys and non-boolean values", () => {
    expect(
      parseChecklistState({
        stellarAccountCreated: true,
        unknownStep: true,
        addressRegistered: "yes",
        readinessConfirmed: 1,
        usdcTrustlineAdded: false,
      })
    ).toEqual({
      stellarAccountCreated: true,
      usdcTrustlineAdded: false,
    });
  });

  it("handles legacy or malformed object shapes without throwing", () => {
    expect(
      parseChecklistState({
        steps: { stellarAccountCreated: true },
        checklistCompleted: { addressRegistered: true },
      })
    ).toEqual({});

    expect(parseChecklistState({})).toEqual({});
  });
});
