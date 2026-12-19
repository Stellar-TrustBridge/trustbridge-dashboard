import { describe, expect, it } from "vitest";

import { isValidGAddress, normalizeGAddress } from "@/lib/stellar-address";
import { isValidStellarAddress, normalizeStellarAddress } from "@/lib/stellar";

describe("normalizeStellarAddress (Issue #887)", () => {
  const VALID = "GDXNXL25GDM3N5LAR5FALA3VSGHFET3EOKLXRP3ITPPMR3PISTQSKSFS";

  it("trims whitespace and canonicalizes lowercase G-addresses consistently", () => {
    const lowercase = VALID.toLowerCase();
    const normalized = normalizeStellarAddress(`  ${lowercase}\n`);

    expect(normalized).toBe(VALID);
    expect(normalized).toBe(normalizeGAddress(`  ${lowercase}\n`));
    expect(isValidStellarAddress(normalized)).toBe(true);
    expect(isValidGAddress(lowercase)).toBe(true);
    expect(isValidGAddress(normalized)).toBe(true);
  });

  it.each([
    ["muxed M-address", `M${VALID.slice(1)}`],
    ["contract C-address", `C${VALID.slice(1)}`],
    ["checksum-invalid G-address", `${VALID.slice(0, -1)}A`],
    ["zero-width character", `${VALID.slice(0, 10)}\u200b${VALID.slice(10)}`],
  ])("rejects %s under the registration G-address policy", (_label, address) => {
    const normalized = normalizeStellarAddress(address);
    expect(isValidStellarAddress(normalized)).toBe(false);
    expect(isValidGAddress(normalized)).toBe(false);
  });

  it("keeps normalization aligned between server and client helpers", () => {
    for (const address of [VALID, ` ${VALID.toLowerCase()} `, ` ${VALID}\n`]) {
      expect(normalizeStellarAddress(address)).toBe(normalizeGAddress(address));
    }
  });
});
