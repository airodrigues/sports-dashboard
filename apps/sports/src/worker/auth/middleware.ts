import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { Env } from '../env';
import { SESSION_COOKIE, verifySession } from './session';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Mutations must be JSON: a cross-site form can't send that content type without CORS preflight (CSRF). */
export function isJsonMutationOk(method: string, contentType: string | undefined): boolean {
  return SAFE.has(method) || (contentType ?? '').toLowerCase().startsWith('application/json');
}

/**
 * Guards /api/*: a valid session cookie is required. Fails closed — without APP_PASSWORD_HASH and
 * SESSION_SECRET configured, everything is 401. AUTH_BYPASS exists only for the automated tests.
 */
export const sessionMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (c.env.AUTH_BYPASS === 'true') return next();
  const secret = c.env.SESSION_SECRET;
  if (!c.env.APP_PASSWORD_HASH || !secret) return c.json({ error: 'unauthorized' }, 401);
  const token = getCookie(c, SESSION_COOKIE);
  if (!token || !(await verifySession(secret, token, Date.now()))) return c.json({ error: 'unauthorized' }, 401);
  if (!isJsonMutationOk(c.req.method, c.req.header('content-type'))) return c.json({ error: 'unsupported_media_type' }, 415);
  return next();
});
