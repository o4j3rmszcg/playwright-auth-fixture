import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export interface TotpOptions {
  digits?: number;
  period?: number;
  algorithm?: 'sha1' | 'sha256' | 'sha512';
}

/** Decode an RFC 4648 base32 secret, tolerating spaces, dashes and padding. */
export function decodeBase32(input: string): Buffer {
  const clean = input.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (!clean) throw new Error('empty base32 secret');

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error(`invalid base32 character: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generate the authenticator-app code for `at`. Defaults match the usual
 * six digit, 30 second, SHA-1 profile.
 */
export function generateTotp(
  secret: string,
  at: number = Date.now(),
  options: TotpOptions = {},
): string {
  const { digits = 6, period = 30, algorithm = 'sha1' } = options;

  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / period)));

  const digest = createHmac(algorithm, decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;

  return String(binary % 10 ** digits).padStart(digits, '0');
}

/**
 * Compare a submitted code against the window around `at`. `window` is in
 * steps (periods), so 1 covers the previous and next code.
 */
export function verifyTotp(
  secret: string,
  token: string,
  options: TotpOptions = {},
  window = 1,
  at: number = Date.now(),
): boolean {
  const { period = 30 } = options;
  const submitted = Buffer.from(token.padStart(options.digits ?? 6, '0'));

  for (let step = -window; step <= window; step += 1) {
    const expected = Buffer.from(generateTotp(secret, at + step * period * 1000, options));
    if (expected.length === submitted.length && timingSafeEqual(expected, submitted)) {
      return true;
    }
  }
  return false;
}
