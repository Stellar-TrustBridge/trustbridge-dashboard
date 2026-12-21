import { describe, expect, it } from "vitest";

import { getActiveLocale } from "@/lib/locale";

describe("getActiveLocale", () => {
  it("uses the canonical locale from the active locale cookie", () => {
    expect(getActiveLocale("fr-ca")).toBe("fr-CA");
  });

  it("falls back to English when the locale is absent or invalid", () => {
    expect(getActiveLocale()).toBe("en");
    expect(getActiveLocale("not a locale")).toBe("en");
  });
});
