import { expect, test } from '@playwright/test';
import { decodeBase32, generateTotp, verifyTotp } from './totp.js';

// RFC 6238 appendix B secret "12345678901234567890", base32 encoded.
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

test('matches the RFC 6238 SHA-1 vector', () => {
  expect(generateTotp(SECRET, 59_000, { digits: 8 })).toBe('94287082');
  expect(generateTotp(SECRET, 1_111_111_109_000, { digits: 8 })).toBe('07081804');
});

test('emits six digits by default', () => {
  expect(generateTotp(SECRET, 59_000)).toBe('287082');
});

test('accepts a code one step old but not two', () => {
  const at = 1_700_000_000_000;
  const previous = generateTotp(SECRET, at - 30_000);

  expect(verifyTotp(SECRET, previous, {}, 1, at)).toBe(true);
  expect(verifyTotp(SECRET, previous, {}, 0, at)).toBe(false);
});

test('rejects a malformed secret', () => {
  expect(() => decodeBase32('ABC1')).toThrow('invalid base32 character: 1');
  expect(() => decodeBase32('')).toThrow('empty base32 secret');
});
