import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readChallenge, signChallenge } from '../../src/worker/auth/challenge';
import { hashPassword } from '../../src/worker/auth/password';
import { getDb } from '../../src/worker/db/client';
import { loginAttempts, passkeys } from '../../src/worker/db/schema';
import { app } from '../../src/worker/index';
import { createAuthenticator } from './fake-authenticator';

const SECRET = 's'.repeat(43);
const now = 1_800_000_000_000;
const CH = 'c'.repeat(42) + 'A';

describe('passkey challenge cookie', () => {
  it('round-trips the challenge for the same purpose within 5 minutes', async () => {
    const t = await signChallenge(SECRET, 'auth', CH, now);
    expect(await readChallenge(SECRET, 'auth', t, now + 299_000)).toBe(CH);
  });

  it('rejects another purpose, an expired, tampered or foreign token', async () => {
    const t = await signChallenge(SECRET, 'reg', CH, now);
    expect(await readChallenge(SECRET, 'auth', t, now)).toBeNull();
    expect(await readChallenge(SECRET, 'reg', t, now + 301_000)).toBeNull();
    expect(await readChallenge(SECRET, 'reg', t.replace(`.${CH}.`, `.${CH.slice(0, -1)}B.`), now)).toBeNull();
    expect(await readChallenge('o'.repeat(43), 'reg', t, now)).toBeNull();
    expect(await readChallenge(SECRET, 'reg', 'garbage', now)).toBeNull();
    expect(await readChallenge(SECRET, 'reg', undefined, now)).toBeNull();
  });
});

const ORIGIN = 'https://sports.example.test';
const RP_ID = 'sports.example.test';
let authEnv: typeof env;

beforeAll(async () => {
  authEnv = { ...env, AUTH_BYPASS: undefined, APP_PASSWORD_HASH: await hashPassword('segredo'), SESSION_SECRET: SECRET };
});

type Init = Omit<RequestInit, 'body'> & { ip?: string; cookie?: string; body?: string };
const call = (path: string, init: Init = {}, e = authEnv) =>
  app.fetch(
    new Request(`${ORIGIN}${path}`, {
      ...init,
      headers: {
        'CF-Connecting-IP': init.ip ?? '1.1.1.1',
        ...(init.method && init.method !== 'GET' ? { 'content-type': 'application/json' } : {}),
        ...(init.cookie ? { cookie: init.cookie } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    }),
    e,
  );
const post = (path: string, body: unknown, init: Init = {}) => call(path, { ...init, method: 'POST', body: JSON.stringify(body) });
const cookieValue = (r: Response, name: string) => {
  const m = new RegExp(`${name}=([^;]*)`).exec(r.headers.get('set-cookie') ?? '');
  return m ? `${name}=${m[1]}` : '';
};

async function session() {
  return cookieValue(await post('/api/auth/login', { password: 'segredo' }), 'sports_session');
}

type Fake = Awaited<ReturnType<typeof createAuthenticator>>;

/** Enrols a fresh synthetic authenticator through the API. */
async function enrol(name = 'Android · Chrome') {
  const auth = await createAuthenticator();
  const s = await session();
  const opts = await post('/api/auth/passkey/register/options', {}, { cookie: s });
  expect(opts.status).toBe(200);
  const options = (await opts.json()) as { challenge: string; rp: { id: string }; authenticatorSelection: Record<string, string> };
  const wa = cookieValue(opts, 'sports_wa');
  const response = await auth.register({ challenge: options.challenge, origin: ORIGIN, rpId: RP_ID });
  const r = await post('/api/auth/passkey/register', { response, name }, { cookie: `${s}; ${wa}` });
  return { auth, s, options, r };
}

async function passkeyLogin(auth: Fake, opts: { origin?: string; ip?: string } = {}) {
  const o = await post('/api/auth/passkey/login/options', {}, { ip: opts.ip });
  const { challenge } = (await o.json()) as { challenge: string };
  const response = await auth.login({ challenge, origin: opts.origin ?? ORIGIN, rpId: RP_ID });
  return post('/api/auth/passkey/login', { response }, { cookie: cookieValue(o, 'sports_wa'), ip: opts.ip });
}

describe('passkey routes', () => {
  beforeEach(async () => {
    const db = getDb(env.DB);
    await db.delete(loginAttempts);
    await db.delete(passkeys);
  });

  it('registers a passkey for this site with user verification required', async () => {
    const { options, r } = await enrol();
    expect(options.rp.id).toBe(RP_ID);
    expect(options.authenticatorSelection).toMatchObject({ residentKey: 'required', userVerification: 'required' });
    expect(r.status).toBe(201);
    expect(r.headers.get('set-cookie')).toMatch(/sports_wa=;/);
    const rows = await getDb(env.DB).select().from(passkeys);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Android · Chrome', counter: 0, transports: ['internal'], lastUsedAt: null });
  });

  it('logs in with the passkey: session cookie, counter and last use updated, challenge cleared', async () => {
    const { auth } = await enrol();
    const r = await passkeyLogin(auth);
    expect(r.status).toBe(204);
    const sessionCookie = cookieValue(r, 'sports_session');
    expect(sessionCookie).toMatch(/^sports_session=\d+\./);
    expect(r.headers.get('set-cookie')).toMatch(/sports_wa=;/);
    expect((await call('/api/auth/session', { cookie: sessionCookie })).status).toBe(204);
    const [row] = await getDb(env.DB).select().from(passkeys);
    expect(row!.counter).toBe(1);
    expect(row!.lastUsedAt).toBeGreaterThan(0);
  });

  it('lists and removes devices; a removed passkey can no longer log in', async () => {
    const { auth, s } = await enrol('iPhone · Safari');
    const list = await (await call('/api/auth/passkeys', { cookie: s })).json();
    expect(list).toEqual([{ id: auth.id, name: 'iPhone · Safari', createdAt: expect.any(Number), lastUsedAt: null }]);
    expect((await call(`/api/auth/passkeys/${auth.id}`, { method: 'DELETE', cookie: s })).status).toBe(204);
    const r = await passkeyLogin(auth);
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: 'unknown_credential' });
  });

  it('rejects a response signed for another origin', async () => {
    const { auth } = await enrol();
    const r = await passkeyLogin(auth, { origin: 'https://evil.example' });
    expect(r.status).toBe(401);
    expect(r.headers.get('set-cookie') ?? '').not.toMatch(/sports_session=\d/);
  });

  it('needs the challenge cookie, and a registration challenge does not log in', async () => {
    const { auth, s } = await enrol();
    const o = await post('/api/auth/passkey/login/options', {});
    const { challenge } = (await o.json()) as { challenge: string };
    const response = await auth.login({ challenge, origin: ORIGIN, rpId: RP_ID });
    expect((await post('/api/auth/passkey/login', { response })).status).toBe(400);
    const reg = await post('/api/auth/passkey/register/options', {}, { cookie: s });
    const regChallenge = ((await reg.json()) as { challenge: string }).challenge;
    const forged = await auth.login({ challenge: regChallenge, origin: ORIGIN, rpId: RP_ID });
    expect((await post('/api/auth/passkey/login', { response: forged }, { cookie: cookieValue(reg, 'sports_wa') })).status).toBe(400);
  });

  it('counts failed passkey logins toward the per-IP limit', async () => {
    const { auth } = await enrol();
    for (let i = 0; i < 5; i++) expect((await passkeyLogin(auth, { origin: 'https://evil.example', ip: '7.7.7.7' })).status).toBe(401);
    expect((await passkeyLogin(auth, { ip: '7.7.7.7' })).status).toBe(429);
    expect((await passkeyLogin(auth, { ip: '8.8.8.8' })).status).toBe(204);
  });

  it('fails closed without the secrets and keeps enrolment behind the session', async () => {
    const noSecret = { ...authEnv, SESSION_SECRET: undefined };
    expect((await call('/api/auth/passkey/login/options', { method: 'POST', body: '{}' }, noSecret)).status).toBe(401);
    expect((await post('/api/auth/passkey/register/options', {})).status).toBe(401);
    expect((await call('/api/auth/passkeys')).status).toBe(401);
    expect((await call('/api/auth/passkeys/x', { method: 'DELETE' })).status).toBe(401);
  });

  it('rejects non-JSON and oversized bodies', async () => {
    const r = await call('/api/auth/passkey/login', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'x' });
    expect(r.status).toBe(415);
    expect((await post('/api/auth/passkey/login', { response: { id: 'x'.repeat(5000) } })).status).toBe(400);
  });
});
