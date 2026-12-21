import { Keypair, StrKey } from "stellar-sdk";
import { describe, expect, it } from "vitest";

import { isValidGAddress, normalizeGAddress } from "@/lib/stellar-address";

describe("stellar-address", () => {
  // Checksum-valid Ed25519 G-address (StrKey.isValidEd25519PublicKey)
  const VALID =
    "GDXNXL25GDM3N5LAR5FALA3VSGHFET3EOKLXRP3ITPPMR3PISTQSKSFS";

  it("accepts a checksum-valid G-address", () => {
    expect(isValidGAddress(VALID)).toBe(true);
    expect(isValidGAddress(`  ${VALID}  `)).toBe(true);
  });

  it("rejects empty, short, or checksum-invalid addresses", () => {
    expect(isValidGAddress("")).toBe(false);
    expect(isValidGAddress("GABC")).toBe(false);
    // Same length/charset but wrong checksum — must not QR this.
    expect(
      isValidGAddress("GDXNXL25GDM3N5LAR5FALA3VSGHFET3EOKLXRP3ITPPMR3PISTQSKSFA")
    ).toBe(false);
    expect(isValidGAddress("S" + VALID.slice(1))).toBe(false);
  });

  it("normalizes whitespace", () => {
    expect(normalizeGAddress(`  ${VALID}\n`)).toBe(VALID);
  });
});

describe("isValidGAddress without stellar-sdk", () => {
  it("accepts generated keys and agrees with StrKey on corrupted ones", () => {
    for (let i = 0; i < 100; i += 1) {
      const address = Keypair.random().publicKey();
      expect(isValidGAddress(address)).toBe(true);

      const at = 1 + (i % 55);
      const swapped = address[at] === "A" ? "B" : "A";
      const corrupted = address.slice(0, at) + swapped + address.slice(at + 1);
      expect(isValidGAddress(corrupted)).toBe(
        StrKey.isValidEd25519PublicKey(corrupted)
      );
    }
  });

  it("rejects secret, muxed, truncated and lowercase values", () => {
    const key = Keypair.random();
    for (const value of [
      key.secret(),
      `M${key.publicKey().slice(1)}`,
      key.publicKey().slice(0, -1),
      key.publicKey().toLowerCase(),
    ]) {
      expect(isValidGAddress(value)).toBe(false);
    }
  });
});
