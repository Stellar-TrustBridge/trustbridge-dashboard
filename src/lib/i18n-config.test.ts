import { describe, expect, it } from "vitest";

import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  isSupportedLocale,
  resolveLocale,
} from "@/lib/i18n-config";

describe("i18n-config", () => {
  it("DEFAULT_LOCALE is in SUPPORTED_LOCALES", () => {
    expect(SUPPORTED_LOCALES).toContain(DEFAULT_LOCALE);
  });

  describe("isSupportedLocale", () => {
    it("returns true for supported locales en, es, pt", () => {
      expect(isSupportedLocale("en")).toBe(true);
      expect(isSupportedLocale("es")).toBe(true);
      expect(isSupportedLocale("pt")).toBe(true);
    });

    it("returns false for an unsupported locale", () => {
      expect(isSupportedLocale("fr")).toBe(false);
      expect(isSupportedLocale("de")).toBe(false);
    });
  });

  describe("resolveLocale", () => {
    it("returns default for null, undefined, and empty string", () => {
      expect(resolveLocale(null)).toBe(DEFAULT_LOCALE);
      expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE);
      expect(resolveLocale("")).toBe(DEFAULT_LOCALE);
    });

    it("resolves region tags like pt-BR to the supported base locale", () => {
      expect(resolveLocale("pt-BR")).toBe("pt");
      expect(resolveLocale("es-MX")).toBe("es");
    });

    it("resolves mixed case locales", () => {
      expect(resolveLocale("EN")).toBe("en");
      expect(resolveLocale("Es")).toBe("es");
      expect(resolveLocale("PT_br")).toBe("pt");
    });
  });
});
