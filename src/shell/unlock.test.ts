import { describe, expect, it } from 'vitest';
import { checkCode, codeHash, normalizeCode, type Members } from './unlock';

describe('member codes', () => {
  it('treats spacing, case and dashes as the same code', () => {
    expect(normalizeCode(' Acid  Marine-HIVE ')).toBe('acid-marine-hive');
    expect(normalizeCode('acid marine hive')).toBe('acid-marine-hive');
    expect(normalizeCode('   ')).toBe('');
  });

  it('matches the PBKDF2-HMAC-SHA256 test vector from RFC 7914', async () => {
    // "passwd" / "salt" / 1 iteration, first 32 bytes.
    expect(await codeHash('passwd', 'salt', 1)).toBe('55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc');
  });

  it('accepts a listed code and rejects everything else', async () => {
    const members: Members = { salt: 'test-salt', iterations: 1000, hashes: [] };
    members.hashes.push(await codeHash('acid marine hive', members.salt, members.iterations));
    expect(await checkCode('Acid Marine Hive', members)).toBe(members.hashes[0]);
    expect(await checkCode('acid-marine-hive', members)).toBe(members.hashes[0]);
    expect(await checkCode('acid marine hives', members)).toBeNull();
    expect(await checkCode('', members)).toBeNull();
  });
});
