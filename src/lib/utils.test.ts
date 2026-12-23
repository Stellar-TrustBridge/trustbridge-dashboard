import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calculatePercent,
  clampPercent,
  formatGithubHandle,
  formatRelativeTime,
  formatXlmBalance,
  getInitials,
  isExternalUrl,
  shortenAddress,
} from "./utils";

describe("utils", () => {
  describe("shortenAddress", () => {
    it("shortens with default prefix/suffix", () => {
      const addr = "GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCDEFG";
      expect(shortenAddress(addr)).toBe("GABCDE…DEFG");
    });

    it("shortens with custom prefix/suffix", () => {
      const addr = "GABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890ABCDEFG";
      expect(shortenAddress(addr, 4, 3)).toBe("GABC…EFG");
    });

    it("returns short input unchanged", () => {
      expect(shortenAddress("SHORT", 6, 4)).toBe("SHORT");
      expect(shortenAddress("1234567890", 6, 4)).toBe("1234567890");
    });
  });

  describe("clampPercent", () => {
    it("clamps values below 0", () => {
      expect(clampPercent(-5)).toBe(0);
    });

    it("clamps values above 100", () => {
      expect(clampPercent(150)).toBe(100);
    });

    it("returns 0 for NaN", () => {
      expect(clampPercent(NaN)).toBe(0);
    });
  });

  describe("calculatePercent", () => {
    it("returns 0 when total is 0", () => {
      expect(calculatePercent(5, 0)).toBe(0);
    });
  });

  describe("formatRelativeTime", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("returns Never for null", () => {
      expect(formatRelativeTime(null)).toBe("Never");
    });

    it("formats a string date", () => {
      expect(formatRelativeTime("2026-01-01T11:30:00Z")).toBe("30m ago");
    });

    it("formats a Date object", () => {
      expect(formatRelativeTime(new Date("2025-12-31T12:00:00Z"))).toBe(
        "1d ago"
      );
    });
  });

  describe("getInitials", () => {
    it("returns initials from a name", () => {
      expect(getInitials("Ada Lovelace")).toBe("AL");
    });

    it("returns ? for empty input", () => {
      expect(getInitials("   ")).toBe("?");
    });
  });

  describe("formatGithubHandle", () => {
    it("normalizes a handle with @ prefix", () => {
      expect(formatGithubHandle("@octocat")).toBe("@octocat");
    });

    it("adds @ to a bare handle and trims", () => {
      expect(formatGithubHandle("  alice  ")).toBe("@alice");
    });

    it("returns @unknown for empty input", () => {
      expect(formatGithubHandle("   ")).toBe("@unknown");
    });
  });

  describe("isExternalUrl", () => {
    it("returns true for http/https URLs", () => {
      expect(isExternalUrl("https://example.com")).toBe(true);
      expect(isExternalUrl("http://example.com")).toBe(true);
    });

    it("returns false for non-external values", () => {
      expect(isExternalUrl("/relative/path")).toBe(false);
      expect(isExternalUrl("mailto:test@example.com")).toBe(false);
    });
  });

  describe("formatXlmBalance", () => {
    it("formats a numeric balance with default digits", () => {
      expect(formatXlmBalance("123.4567")).toBe("123.46");
    });

    it("formats with custom digits", () => {
      expect(formatXlmBalance("1.2", 4)).toBe("1.2000");
    });

    it("returns 0 for invalid input", () => {
      expect(formatXlmBalance("nope")).toBe("0");
    });
  });
});
