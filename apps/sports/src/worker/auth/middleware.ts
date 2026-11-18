import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { Env } from '../env';
import { SESSION_COOKIE, sessionExpiry, signSession, verifySession, SESSION_TTL_S } from './session';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Sessions with less than this left are renewed on use (sliding 30-day session). */
const RENEW_BELOW_S = 7 * 24 * 3600;

/** Mutations must be JSON: a cross-site form can't send that content type without CORS preflight (CSRF). */
export function isJsonMutationOk(method: string, contentType: string | undefined): boolean {
  return SAFE.has(method) || (contentType ?? '').toLowerCase().startsWith('application/json');
}

/** Health data must never sit in a browser or proxy cache. */
export const noStore = createMiddleware(async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

/**
 * Guards /api/*: a valid session cookie is required. Fails closed — without APP_PASSWORD_HASH and
 * SESSION_SECRET configured, everything is 401. AUTH_BYPASS exists only for the automated tests.
 */
export const sessionMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (c.env.AUTH_BYPASS === 'true') return next();
  const secret = c.env.SESSION_SECRET;
  if (!c.env.APP_PASSWORD_HASH || !secret) return c.json({ error: 'unauthorized' }, 401);
  const token = getCookie(c, SESSION_COOKIE);
  const now = Date.now();
  if (!token || !(await verifySession(secret, token, now))) return c.json({ error: 'unauthorized' }, 401);
  if (!isJsonMutationOk(c.req.method, c.req.header('content-type'))) return c.json({ error: 'unsupported_media_type' }, 415);
  await next();
  const exp = sessionExpiry(token);
  if (exp !== null && exp - now / 1000 < RENEW_BELOW_S && !c.res.headers.get('set-cookie')) {
    const u = new URL(c.req.url);
    const secure = !(u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
    c.header(
      'Set-Cookie',
      `${SESSION_COOKIE}=${await signSession(secret, now)}; Max-Age=${SESSION_TTL_S}; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax`,
      { append: true },
    );
  }
});
