import { b64url, fromB64url, timingSafeEqual } from './password';
import { hmac } from './session';

/**
 * WebAuthn challenge carried between "options" and "verify" in a short-lived signed cookie, so the
 * public login endpoints never write to D1 before a ceremony succeeds.
 * Format: `<purpose>.<challenge b64url>.<expiry unix s>.<HMAC-SHA256 b64url>`.
 */
export const CHALLENGE_COOKIE = 'sports_wa';
export const CHALLENGE_TTL_S = 300;
export type ChallengePurpose = 'reg' | 'auth';

export async function signChallenge(secret: string, purpose: ChallengePurpose, challenge: string, nowMs: number): Promise<string> {
  const body = `${purpose}.${challenge}.${Math.floor(nowMs / 1000) + CHALLENGE_TTL_S}`;
  return `${body}.${b64url(await hmac(secret, `wa:${body}`))}`;
}

/** The challenge, or null when the token is missing, malformed, expired, forged or for another purpose. */
export async function readChallenge(
  secret: string,
  purpose: ChallengePurpose,
  token: string | undefined,
  nowMs: number,
): Promise<string | null> {
  const m = /^(reg|auth)\.([\w-]{16,128})\.(\d{1,12})\.([\w-]+)$/.exec(token ?? '');
  if (!m || m[1] !== purpose || Number(m[3]) * 1000 <= nowMs) return null;
  try {
    const ok = timingSafeEqual(await hmac(secret, `wa:${m[1]}.${m[2]}.${m[3]}`), fromB64url(m[4]!));
    return ok ? m[2]! : null;
  } catch {
    return null;
  }
}
