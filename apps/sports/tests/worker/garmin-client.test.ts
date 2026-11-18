import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/worker/db/client';
import { garminToken } from '../../src/worker/db/schema';
import { createGarminClient, GarminAuthError, GarminHttpError, getToken } from '../../src/worker/garmin/client';
import { fakeJwt, json, mockFetch } from './helpers';

const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const now = new Date('2026-11-18T12:00:00Z');
const nowS = Math.floor(now.getTime() / 1000);

describe('garmin client', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    await db.delete(garminToken);
  });

  it('reuses stored token when exp is more than 10 min away', async () => {
    await db.insert(garminToken).values({ id: 1, token: 'stored', expiresAt: new Date((nowS + 3600) * 1000).toISOString() });
    const f = mockFetch(() => json({}));
    expect(await getToken(db, env, f.fn, now)).toBe('stored');
    expect(f.calls.filter((c) => c.url.includes(TOKEN_PATH))).toHaveLength(0);
  });

  it('exchanges key when token expires in 5 min', async () => {
    await db.insert(garminToken).values({ id: 1, token: 'old', expiresAt: new Date((nowS + 300) * 1000).toISOString() });
    const jwt = fakeJwt(nowS + 86400);
    const f = mockFetch(() => json({ access_token: jwt }));
    expect(await getToken(db, env, f.fn, now)).toBe(jwt);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]!.url).toBe(`https://personal.connectapi.garmin.com${TOKEN_PATH}`);
    expect(f.calls[0]!.init?.method).toBe('POST');
    expect(new Headers(f.calls[0]!.init?.headers).get('Authorization')).toBe('ApiKey test-key');
  });

  it('accepts the token as a plain-text JWT body (real Garmin response)', async () => {
    const jwt = fakeJwt(nowS + 86400);
    const f = mockFetch(() => new Response(jwt, { status: 200, headers: { 'Content-Type': 'text/plain' } }));
    expect(await getToken(db, env, f.fn, now)).toBe(jwt);
    const [row] = await db.select().from(garminToken);
    expect(row!.expiresAt).toBe(new Date((nowS + 86400) * 1000).toISOString());
  });

  it('throws GarminAuthError on 401 from token endpoint', async () => {
    const f = mockFetch(() => new Response('no', { status: 401 }));
    await expect(getToken(db, env, f.fn, now)).rejects.toBeInstanceOf(GarminAuthError);
  });

  it('get returns null on 204', async () => {
    const f = mockFetch((url) => (url.includes(TOKEN_PATH) ? json({ access_token: fakeJwt(nowS + 86400) }) : new Response(null, { status: 204 })));
    const client = createGarminClient(db, env, f.fn, () => now);
    expect(await client.get('/hrv-service/hrv/2026-11-18')).toBeNull();
  });

  it('get retries once with new token on 401 then succeeds', async () => {
    let dataCalls = 0;
    const f = mockFetch((url) => {
      if (url.includes(TOKEN_PATH)) return json({ access_token: fakeJwt(nowS + 86400) });
      dataCalls++;
      return dataCalls === 1 ? new Response('expired', { status: 401 }) : json({ ok: 1 });
    });
    const client = createGarminClient(db, env, f.fn, () => now);
    expect(await client.get('/x', { a: 1 })).toEqual({ ok: 1 });
    expect(f.calls.filter((c) => c.url.includes(TOKEN_PATH))).toHaveLength(2);
    expect(f.calls.find((c) => c.url.includes('/x'))!.url).toBe('https://personal.connectapi.garmin.com/x?a=1');
  });

  it('get throws a per-request GarminHttpError (not a key error) when 401 persists after renewal', async () => {
    const f = mockFetch((url) => (url.includes(TOKEN_PATH) ? json({ access_token: fakeJwt(nowS + 86400) }) : new Response('no', { status: 401 })));
    const client = createGarminClient(db, env, f.fn, () => now);
    await expect(client.get('/x')).rejects.toBeInstanceOf(GarminHttpError);
  });
});
