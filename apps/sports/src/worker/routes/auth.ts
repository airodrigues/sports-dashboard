import { Hono, type Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { isJsonMutationOk } from '../auth/middleware';
import { verifyPassword } from '../auth/password';
import { SESSION_COOKIE, SESSION_TTL_S, signSession } from '../auth/session';
import type { Env } from '../env';

/** Attempt limits: per client IP, and a global cap against IP rotation. */
export const LOGIN_LIMITS = {
  ip: { max: 5, windowMs: 15 * 60_000 },
  global: { max: 30, windowMs: 60 * 60_000 },
} as const;

const Body = z.object({ password: z.string().min(1).max(200) });

type Limit = { max: number; windowMs: number };

/** Seconds until `key` may try again, or 0 when it is not locked. */
async function lockedFor(db: D1Database, key: string, limit: Limit, now: number): Promise<number> {
  const row = await db.prepare('SELECT window_start AS ws, count FROM login_attempts WHERE key = ?').bind(key).first<{ ws: number; count: number }>();
  if (!row || now - row.ws >= limit.windowMs || row.count < limit.max) return 0;
  return Math.ceil((row.ws + limit.windowMs - now) / 1000);
}

function recordFailure(db: D1Database, key: string, limit: Limit, now: number) {
  return db
    .prepare(
      `INSERT INTO login_attempts (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END`,
    )
    .bind(key, now, limit.windowMs);
}

/** `Secure` everywhere except plain-http localhost (local dev). */
function secureCookie(c: Context): boolean {
  const u = new URL(c.req.url);
  return !(u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
}

/** Registered before the session middleware: logging in must not need a session. */
export const loginRoutes = new Hono<{ Bindings: Env }>().post('/login', async (c) => {
  const hash = c.env.APP_PASSWORD_HASH;
  const secret = c.env.SESSION_SECRET;
  if (!hash || !secret) return c.json({ error: 'unauthorized' }, 401);
  if (!isJsonMutationOk('POST', c.req.header('content-type'))) return c.json({ error: 'unsupported_media_type' }, 415);

  const db = c.env.DB;
  const now = Date.now();
  const ipKey = `ip:${c.req.header('CF-Connecting-IP') ?? 'unknown'}`;
  const wait = Math.max(await lockedFor(db, ipKey, LOGIN_LIMITS.ip, now), await lockedFor(db, 'global', LOGIN_LIMITS.global, now));
  if (wait > 0) return c.json({ error: 'locked', retryAfterS: wait }, 429, { 'Retry-After': String(wait) });

  const parsed = Body.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid' }, 400);

  if (!(await verifyPassword(parsed.data.password, hash))) {
    await db.batch([recordFailure(db, ipKey, LOGIN_LIMITS.ip, now), recordFailure(db, 'global', LOGIN_LIMITS.global, now)]);
    return c.json({ error: 'wrong_password' }, 401);
  }
  await db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(ipKey).run();
  setCookie(c, SESSION_COOKIE, await signSession(secret, now), {
    httpOnly: true,
    secure: secureCookie(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_S,
  });
  return c.body(null, 204);
});

/** Behind the session middleware. */
export const sessionRoutes = new Hono<{ Bindings: Env }>()
  .get('/session', (c) => c.body(null, 204))
  .post('/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookie(c), httpOnly: true, sameSite: 'Lax' });
    return c.body(null, 204);
  });
