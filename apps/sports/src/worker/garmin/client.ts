import { eq } from 'drizzle-orm';
import { SYNC } from '../../shared/metrics-config';
import type { DB } from '../db/client';
import { garminToken } from '../db/schema';
import type { Env } from '../env';

export const GARMIN_BASE = 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';

export class GarminAuthError extends Error {
  constructor(message = 'Garmin API key rejected') {
    super(message);
    this.name = 'GarminAuthError';
  }
}

export class GarminHttpError extends Error {
  constructor(public status: number, path: string) {
    super(`Garmin ${status} on ${path}`);
    this.name = 'GarminHttpError';
  }
}

type Fetch = typeof fetch;

function jwtExp(token: string): number | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** Accepts the token under the field names Garmin may use; expiry from the JWT `exp`, else `expires_in`, else 24h. */
function parseTokenResponse(body: Record<string, unknown>, now: Date): { token: string; expiresAt: Date } {
  const token = [body.access_token, body.accessToken, body.token].find((v) => typeof v === 'string') as string | undefined;
  if (!token) throw new GarminAuthError('Token response without token field');
  const exp = jwtExp(token);
  const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : 24 * 3600;
  const expiresAt = exp ? new Date(exp * 1000) : new Date(now.getTime() + expiresIn * 1000);
  return { token, expiresAt };
}

/** Garmin returns the JWT as a plain-text body; a JSON object (or JSON string) is still accepted. */
function readTokenBody(text: string): Record<string, unknown> {
  const t = text.trim();
  if (t.startsWith('{')) return JSON.parse(t) as Record<string, unknown>;
  return { token: t.replace(/^"|"$/g, '') };
}

export async function getToken(db: DB, env: Env, fetchImpl: Fetch, now: Date, forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const [row] = await db.select().from(garminToken).where(eq(garminToken.id, 1));
    const marginMs = SYNC.tokenRefreshMarginMin * 60_000;
    if (row && new Date(row.expiresAt).getTime() - now.getTime() > marginMs) return row.token;
  }
  const res = await fetchImpl(`${GARMIN_BASE}${TOKEN_PATH}`, {
    method: 'POST',
    headers: { Authorization: `ApiKey ${env.GARMIN_PERSONAL_API_KEY}` },
  });
  if (res.status === 401 || res.status === 403) throw new GarminAuthError();
  if (!res.ok) throw new GarminHttpError(res.status, TOKEN_PATH);
  const { token, expiresAt } = parseTokenResponse(readTokenBody(await res.text()), now);
  await db
    .insert(garminToken)
    .values({ id: 1, token, expiresAt: expiresAt.toISOString() })
    .onConflictDoUpdate({ target: garminToken.id, set: { token, expiresAt: expiresAt.toISOString() } });
  return token;
}

export interface GarminClient {
  get<T>(path: string, query?: Record<string, string | number>): Promise<T | null>;
}

export function createGarminClient(db: DB, env: Env, fetchImpl: Fetch = fetch, clock: () => Date = () => new Date()): GarminClient {
  return {
    async get<T>(path: string, query?: Record<string, string | number>): Promise<T | null> {
      const url = new URL(path, GARMIN_BASE);
      for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, String(v));
      const call = async (token: string) =>
        fetchImpl(url.href, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });

      let res = await call(await getToken(db, env, fetchImpl, clock()));
      if (res.status === 401) res = await call(await getToken(db, env, fetchImpl, clock(), true));
      // Only the token exchange decides that the key is bad; a data endpoint refusing is a per-stream error.
      if (res.status === 204) return null;
      if (!res.ok) throw new GarminHttpError(res.status, path);
      return (await res.json()) as T;
    },
  };
}
