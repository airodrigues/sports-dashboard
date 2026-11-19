import { b64url, fromB64url, timingSafeEqual } from './password';

/** Session cookie: `<expiry unix seconds>.<HMAC-SHA256(expiry, SESSION_SECRET) b64url>`. */
export const SESSION_COOKIE = 'sports_session';
export const SESSION_TTL_S = 30 * 24 * 3600;

const enc = new TextEncoder();

export async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function signSession(secret: string, nowMs: number, ttlS = SESSION_TTL_S): Promise<string> {
  const exp = String(Math.floor(nowMs / 1000) + ttlS);
  return `${exp}.${b64url(await hmac(secret, exp))}`;
}

export async function verifySession(secret: string, token: string, nowMs: number): Promise<boolean> {
  const m = /^(\d{1,12})\.([\w-]+)$/.exec(token ?? '');
  if (!m) return false;
  if (Number(m[1]) * 1000 <= nowMs) return false;
  try {
    return timingSafeEqual(await hmac(secret, m[1]!), fromB64url(m[2]!));
  } catch {
    return false;
  }
}

/** Expiry (unix seconds) of a well-formed token, without verifying it. */
export function sessionExpiry(token: string): number | null {
  const m = /^(\d{1,12})\./.exec(token);
  return m ? Number(m[1]) : null;
}
