import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from '../env';

const jwksByTeam = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/**
 * Validates the Cloudflare Access JWT on every /api request (defense in depth behind Access).
 * Fails closed: without team domain + audience configured, everything is 401 unless DEV_BYPASS_ACCESS=true.
 */
export const accessMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (c.env.DEV_BYPASS_ACCESS === 'true') return next();
  const team = c.env.CF_ACCESS_TEAM_DOMAIN;
  const aud = c.env.CF_ACCESS_AUD;
  const token = c.req.header('Cf-Access-Jwt-Assertion');
  if (!team || !aud || !token) return c.json({ error: 'unauthorized' }, 401);
  let jwks = jwksByTeam.get(team);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`));
    jwksByTeam.set(team, jwks);
  }
  try {
    await jwtVerify(token, jwks, { issuer: `https://${team}`, audience: aud });
  } catch {
    return c.json({ error: 'unauthorized' }, 401);
  }
  return next();
});
