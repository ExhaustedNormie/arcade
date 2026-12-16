/**
 * Member codes.
 *
 * Patrons get a code in the monthly post. The site ships only a stretched
 * hash of it (public/members.json), never the code. Stretching matters: the
 * hash file is public, and one plain SHA-256 of a three-word code can be
 * brute-forced in minutes. PBKDF2 with a high iteration count makes each
 * guess cost that many hashes, for well under a second on the one device
 * that actually unlocks.
 *
 * This is a lock for honest people, by design: a shared code is free reach.
 */
export interface Members {
  salt: string;
  iterations: number;
  /** Hex hashes of the codes that work right now (this month and last). */
  hashes: string[];
}

/** "Acid  Marine-HIVE " and "acid marine hive" are the same code. */
export function normalizeCode(code: string): string {
  return code
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function codeHash(code: string, salt: string, iterations: number): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(normalizeCode(code)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations }, key, 256);
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The matching hash when the code is valid, otherwise null. */
export async function checkCode(code: string, members: Members): Promise<string | null> {
  if (normalizeCode(code) === '' || !Number.isInteger(members.iterations) || members.iterations < 1) return null;
  const hash = await codeHash(code, members.salt, members.iterations);
  return members.hashes.includes(hash) ? hash : null;
}

/** Loads the current hashes. Fetched, not bundled, so a monthly code change does not touch the game's files. */
export async function fetchMembers(): Promise<Members | null> {
  try {
    const response = await fetch('/members.json', { cache: 'no-cache' });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<Members>;
    if (typeof data.salt !== 'string' || typeof data.iterations !== 'number' || !Array.isArray(data.hashes)) return null;
    return { salt: data.salt, iterations: data.iterations, hashes: data.hashes.filter((hash) => typeof hash === 'string') };
  } catch {
    return null;
  }
}
