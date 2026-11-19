import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/worker/auth/password';
import { signSession, verifySession } from '../../src/worker/auth/session';
import { getDb } from '../../src/worker/db/client';
import { loginAttempts } from '../../src/worker/db/schema';
import { app } from '../../src/worker/index';
import { LOGIN_LIMITS } from '../../src/worker/routes/auth';

const SECRET = 's'.repeat(43);
let authEnv: typeof env;

beforeAll(async () => {
  authEnv = { ...env, AUTH_BYPASS: undefined, APP_PASSWORD_HASH: await hashPassword('segredo'), SESSION_SECRET: SECRET };
});

const call = (path: string, init: RequestInit & { ip?: string } = {}, e = authEnv) =>
  app.fetch(new Request(`https://x${path}`, { ...init, headers: { 'CF-Connecting-IP': init.ip ?? '1.1.1.1', ...init.headers } }), e);
const login = (password: string, ip = '1.1.1.1') =>
  call('/api/auth/login', { method: 'POST', ip, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
const cookieOf = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0]!;

describe('password hashing', () => {
  it('stores PBKDF2 with the iteration count and verifies only the right password', async () => {
    const h = await hashPassword('pace-61');
    expect(h).toMatch(/^pbkdf2\$30000\$[\w-]+\$[\w-]+$/);
    expect(await verifyPassword('pace-61', h)).toBe(true);
    expect(await verifyPassword('pace-62', h)).toBe(false);
  });

  it('rejects malformed hashes instead of throwing', async () => {
    expect(await verifyPassword('x', 'garbage')).toBe(false);
    expect(await verifyPassword('x', '')).toBe(false);
  });
});

describe('session tokens', () => {
  const now = 1_800_000_000_000;
  it('accepts a valid token until it expires', async () => {
    const t = await signSession(SECRET, now, 3600);
    expect(await verifySession(SECRET, t, now + 1000)).toBe(true);
    expect(await verifySession(SECRET, t, now + 3601_000)).toBe(false);
  });

  it('rejects a tampered token or another secret', async () => {
    const t = await signSession(SECRET, now, 3600);
    const [exp, sig] = t.split('.');
    expect(await verifySession(SECRET, `${Number(exp) + 999}.${sig}`, now)).toBe(false);
    expect(await verifySession('o'.repeat(43), t, now)).toBe(false);
    expect(await verifySession(SECRET, 'nonsense', now)).toBe(false);
  });
});

describe('login gate', () => {
  beforeEach(async () => {
    await getDb(env.DB).delete(loginAttempts);
  });

  it('blocks the API without a session and keeps health public', async () => {
    expect((await call('/api/overview')).status).toBe(401);
    expect((await call('/api/finance')).status).toBe(401);
    expect((await call('/api/finance/statements', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
    expect((await call('/api/health')).status).toBe(200);
  });

  it('fails closed when the password or secret is not configured', async () => {
    const r = await login('segredo');
    const cookie = cookieOf(r);
    const unconfigured = { ...authEnv, APP_PASSWORD_HASH: undefined };
    expect((await call('/api/overview', { headers: { cookie } }, unconfigured)).status).toBe(401);
    const noSecret = { ...authEnv, SESSION_SECRET: undefined };
    expect((await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"segredo"}' }, noSecret)).status).toBe(401);
  });

  it('logs in with the right password and opens the API with the cookie', async () => {
    expect((await login('errada')).status).toBe(401);
    const ok = await login('segredo');
    expect(ok.status).toBe(204);
    const setCookie = ok.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^sports_session=\d+\.[\w-]+;/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(setCookie).toMatch(/Secure/);
    expect(setCookie).toMatch(/Max-Age=2592000/);
    const cookie = cookieOf(ok);
    expect((await call('/api/auth/session', { headers: { cookie } })).status).toBe(204);
    expect((await call('/api/overview', { headers: { cookie } })).status).toBe(200);
  });

  it('logout clears the cookie', async () => {
    const cookie = cookieOf(await login('segredo'));
    const out = await call('/api/auth/logout', { method: 'POST', headers: { cookie, 'content-type': 'application/json' } });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toMatch(/sports_session=;.*Max-Age=0/);
  });

  it('locks an IP after 5 wrong passwords, even for the right one, and spares other IPs', async () => {
    for (let i = 0; i < 5; i++) expect((await login('errada', '2.2.2.2')).status).toBe(401);
    const locked = await login('segredo', '2.2.2.2');
    expect(locked.status).toBe(429);
    expect(((await locked.json()) as { retryAfterS: number }).retryAfterS).toBeGreaterThan(0);
    expect((await login('segredo', '3.3.3.3')).status).toBe(204);
  });

  it('a correct login resets that IP counter', async () => {
    for (let i = 0; i < 4; i++) await login('errada', '4.4.4.4');
    expect((await login('segredo', '4.4.4.4')).status).toBe(204);
    for (let i = 0; i < 4; i++) expect((await login('errada', '4.4.4.4')).status).toBe(401);
  });

  it('locks everyone after the global cap of wrong passwords in an hour (IP rotation)', async () => {
    for (let i = 0; i < LOGIN_LIMITS.global.max; i++) await login('errada', `10.0.${Math.floor(i / 250)}.${i % 250}`);
    expect((await login('segredo', '10.0.1.1')).status).toBe(429);
  });

  it('holds the per-IP limit under parallel guesses (no check-then-act race)', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => login('errada', '5.5.5.5')));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(15);
  });

  it('renews the cookie when less than 7 days are left', async () => {
    const soon = await signSession(SECRET, Date.now() - (30 - 3) * 86400_000);
    const renewed = await call('/api/auth/session', { headers: { cookie: `sports_session=${soon}` } });
    expect(renewed.status).toBe(204);
    expect(renewed.headers.get('set-cookie')).toMatch(/^sports_session=\d+\./);
    const fresh = await signSession(SECRET, Date.now());
    const kept = await call('/api/auth/session', { headers: { cookie: `sports_session=${fresh}` } });
    expect(kept.headers.get('set-cookie')).toBeNull();
  });

  it('marks every API response as not cacheable', async () => {
    expect((await call('/api/health')).headers.get('cache-control')).toBe('no-store');
    expect((await call('/api/overview')).headers.get('cache-control')).toBe('no-store');
  });

  it('rejects mutations that are not JSON (CSRF)', async () => {
    const cookie = cookieOf(await login('segredo'));
    const r = await call('/api/races', { method: 'POST', headers: { cookie, 'content-type': 'text/plain' }, body: 'x' });
    expect(r.status).toBe(415);
  });
});
