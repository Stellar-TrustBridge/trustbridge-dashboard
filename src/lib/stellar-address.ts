const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const ED25519_PUBLIC_KEY_VERSION = 6 << 3;

/**
 * Client-safe Stellar G-address check (StrKey checksum).
 * Prefer this over format-only regex so we never QR or copy-confirm garbage.
 *
 * Implemented here because `next.config.mjs` replaces `stellar-sdk` with an
 * empty module in the browser bundle, where `StrKey` would be undefined and
 * every address would look invalid.
 */
export function isValidGAddress(address: string): boolean {
  const trimmed = normalizeGAddress(address);
  if (!/^G[A-Z2-7]{55}$/.test(trimmed)) return false;

  // 56 base32 characters are exactly 35 bytes: version, 32-byte key, CRC16.
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of trimmed.split("")) {
    buffer = ((buffer << 5) | BASE32.indexOf(char)) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }

  // CRC16-XModem over version + key, stored little-endian.
  let crc = 0;
  for (const byte of bytes.slice(0, 33)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
  }

  return (
    bytes[0] === ED25519_PUBLIC_KEY_VERSION &&
    (bytes[33] | (bytes[34] << 8)) === crc
  );
}

export function normalizeGAddress(address: string): string {
  return address.trim().toUpperCase();
}
