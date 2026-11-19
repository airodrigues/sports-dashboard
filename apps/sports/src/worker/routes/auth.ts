import { Hono, type Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { isJsonMutationOk } from '../auth/middleware';
import { verifyPassword } from '../auth/password';
import { SESSION_COOKIE, SESSION_TTL_S, signSession } from '../auth/session';
import type { Env } from '../env';

/**
 * Attempt limits: per client IP, and a global cap against IP rotation. The global cap assumes a
 * strong password (deploy refuses weak ones); with it, a hostile flood can only block *new* logins —
 * existing sessions keep working and slide forward (see the session middleware).
 * Recovery: `wrangler d1 execute sports-db --remote --command "DELETE FROM login_attempts"`.
 */
export const LOGIN_LIMITS = {
  ip: { max: 5, windowMs: 15 * 60_000 },
  global: { max: 100, windowMs: 60 * 60_000 },
} as const;

const MAX_BODY_BYTES = 1024;
const Body = z.object({ password: z.string().min(1).max(200) });

type Limit = { max: number; windowMs: number };

/**
 * Atomically counts this attempt against `key` (one statement: no check-then-act race between
 * parallel requests) and returns the count and window start after counting.
 */
function reserve(db: D1Database, key: string, limit: Limit, now: number) {
  return db
    .prepare(
      `INSERT INTO login_attempts (key, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END
       RETURNING count, window_start AS ws`,
    )
    .bind(key, now, limit.windowMs);
}

/**
 * Counts one login attempt (password or passkey) against this client and the global cap.
 * Returns the seconds to wait when either limit is exceeded, else null.
 */
export async function countAttempt(db: D1Database, ipKey: string, now: number): Promise<number | null> {
  const [ip, global] = (await db.batch([reserve(db, ipKey, LOGIN_LIMITS.ip, now), reserve(db, 'global', LOGIN_LIMITS.global, now)])).map(
    (r) => (r.results as { count: number; ws: number }[])[0]!,
  );
  const over = [
    { row: ip!, limit: LOGIN_LIMITS.ip },
    { row: global!, limit: LOGIN_LIMITS.global },
  ].filter(({ row, limit }) => row.count > limit.max);
  if (!over.length) return null;
  return Math.max(...over.map(({ row, limit }) => Math.ceil((row.ws + limit.windowMs - now) / 1000)), 1);
}

/** After a successful login: clear this client's counter, give back the global slot, purge expired rows. */
export async function clearAttempts(db: D1Database, ipKey: string, now: number): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM login_attempts WHERE key = ?').bind(ipKey),
    db.prepare("UPDATE login_attempts SET count = MAX(count - 1, 0) WHERE key = 'global'"),
    db.prepare("DELETE FROM login_attempts WHERE key != 'global' AND ?1 - window_start >= ?2").bind(now, LOGIN_LIMITS.ip.windowMs),
  ]);
}

export function locked(c: Context, wait: number) {
  return c.json({ error: 'locked', retryAfterS: wait }, 429, { 'Retry-After': String(wait) });
}

/** The parsed JSON body, or undefined when it is too large or not JSON. */
export async function readJson(c: Context, maxBytes: number): Promise<unknown> {
  if (Number(c.req.header('content-length') ?? 0) > maxBytes) return undefined;
  const raw = await c.req.text();
  if (raw.length > maxBytes) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** IPv6 clients control a whole /64: count them per /64, not per address. */
export function clientKey(ip: string | undefined): string {
  if (!ip) return 'ip:unknown';
  if (!ip.includes(':')) return `ip:${ip}`;
  return `ip6:${ip.split(':').slice(0, 4).join(':')}`;
}

/** `Secure` everywhere except plain-http localhost (local dev). */
export function secureCookie(c: Context): boolean {
  const u = new URL(c.req.url);
  return !(u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'));
}

export async function issueSession(c: Context<{ Bindings: Env }>, secret: string, now: number) {
  setCookie(c, SESSION_COOKIE, await signSession(secret, now), {
    httpOnly: true,
    secure: secureCookie(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_S,
  });
}

/** Registered before the session middleware: logging in must not need a session. */
export const loginRoutes = new Hono<{ Bindings: Env }>().post('/login', async (c) => {
  const hash = c.env.APP_PASSWORD_HASH;
  const secret = c.env.SESSION_SECRET;
  if (!hash || !secret) return c.json({ error: 'unauthorized' }, 401);
  if (!isJsonMutationOk('POST', c.req.header('content-type'))) return c.json({ error: 'unsupported_media_type' }, 415);
  const parsed = Body.safeParse(await readJson(c, MAX_BODY_BYTES));
  // Malformed input is not a guess: rejected before it can count against (or probe) the limits.
  if (!parsed.success) return c.json({ error: 'invalid' }, 400);

  const now = Date.now();
  const ipKey = clientKey(c.req.header('CF-Connecting-IP'));
  const wait = await countAttempt(c.env.DB, ipKey, now);
  if (wait !== null) return locked(c, wait);

  if (!(await verifyPassword(parsed.data.password, hash))) return c.json({ error: 'wrong_password' }, 401);

  await clearAttempts(c.env.DB, ipKey, now);
  await issueSession(c, secret, now);
  return c.body(null, 204);
});

/** Behind the session middleware. */
export const sessionRoutes = new Hono<{ Bindings: Env }>()
  .get('/session', (c) => c.body(null, 204))
  .post('/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookie(c), httpOnly: true, sameSite: 'Lax' });
    return c.body(null, 204);
  });
