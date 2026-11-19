import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { eq } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { CHALLENGE_COOKIE, CHALLENGE_TTL_S, readChallenge, signChallenge, type ChallengePurpose } from '../auth/challenge';
import { isJsonMutationOk } from '../auth/middleware';
import { b64url, fromB64url } from '../auth/password';
import { getDb } from '../db/client';
import { passkeys } from '../db/schema';
import type { Env } from '../env';
import { clearAttempts, clientKey, countAttempt, issueSession, locked, readJson, secureCookie } from './auth';

/**
 * Fingerprint login with passkeys (WebAuthn). The relying party is this very host, so a passkey
 * made on one domain never works on another. User verification (biometrics or the phone's lock) is
 * required. The single owner is one fixed WebAuthn user, so a phone keeps one passkey for the app.
 */
const RP_NAME = 'Sports';
const USER_NAME = 'sports';
const USER_ID = new TextEncoder().encode('sports');
/** ES256 (phones, most authenticators) and RS256 (Windows Hello). */
const ALGORITHMS = [-7, -257];
const COOKIE_PATH = '/api/auth/passkey';
const MAX_LOGIN_BYTES = 4096;
const MAX_REGISTER_BYTES = 8192;

type C = Context<{ Bindings: Env }>;

const Credential = z.object({ id: z.string().min(1).max(1024), response: z.object({}).passthrough() }).passthrough();
const LoginBody = z.object({ response: Credential });
const RegisterBody = z.object({ response: Credential, name: z.string().trim().min(1).max(60) });

function relyingParty(c: C) {
  const u = new URL(c.req.url);
  return { rpID: u.hostname, origin: u.origin };
}

async function setChallenge(c: C, secret: string, purpose: ChallengePurpose, challenge: string) {
  setCookie(c, CHALLENGE_COOKIE, await signChallenge(secret, purpose, challenge, Date.now()), {
    httpOnly: true,
    secure: secureCookie(c),
    sameSite: 'Strict',
    path: COOKIE_PATH,
    maxAge: CHALLENGE_TTL_S,
  });
}

/** Reads and always clears the challenge cookie: each challenge serves one attempt. */
async function takeChallenge(c: C, secret: string, purpose: ChallengePurpose) {
  const token = getCookie(c, CHALLENGE_COOKIE);
  deleteCookie(c, CHALLENGE_COOKIE, { path: COOKIE_PATH, secure: secureCookie(c), httpOnly: true, sameSite: 'Strict' });
  return readChallenge(secret, purpose, token, Date.now());
}

/** Public, registered before the session middleware: logging in must not need a session. */
export const passkeyLoginRoutes = new Hono<{ Bindings: Env }>()
  .use(async (c, next) => {
    if (!c.env.APP_PASSWORD_HASH || !c.env.SESSION_SECRET) return c.json({ error: 'unauthorized' }, 401);
    if (!isJsonMutationOk(c.req.method, c.req.header('content-type'))) return c.json({ error: 'unsupported_media_type' }, 415);
    await next();
  })
  .post('/login/options', async (c) => {
    const options = await generateAuthenticationOptions({ rpID: relyingParty(c).rpID, userVerification: 'required' });
    await setChallenge(c, c.env.SESSION_SECRET!, 'auth', options.challenge);
    return c.json(options);
  })
  .post('/login', async (c) => {
    const secret = c.env.SESSION_SECRET!;
    const parsed = LoginBody.safeParse(await readJson(c, MAX_LOGIN_BYTES));
    const challenge = await takeChallenge(c, secret, 'auth');
    if (!parsed.success || !challenge) return c.json({ error: 'invalid' }, 400);

    const now = Date.now();
    const ipKey = clientKey(c.req.header('CF-Connecting-IP'));
    const wait = await countAttempt(c.env.DB, ipKey, now);
    if (wait !== null) return locked(c, wait);

    const response = parsed.data.response as unknown as AuthenticationResponseJSON;
    const db = getDb(c.env.DB);
    const [row] = await db.select().from(passkeys).where(eq(passkeys.id, response.id));
    if (!row) return c.json({ error: 'unknown_credential' }, 401);

    const { rpID, origin } = relyingParty(c);
    let result: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
    try {
      result = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: { id: row.id, publicKey: fromB64url(row.publicKey), counter: row.counter, transports: (row.transports ?? []) as never },
      });
    } catch {
      return c.json({ error: 'invalid_passkey' }, 401);
    }
    if (!result.verified) return c.json({ error: 'invalid_passkey' }, 401);

    await db.update(passkeys).set({ counter: result.authenticationInfo.newCounter, lastUsedAt: now }).where(eq(passkeys.id, row.id));
    await clearAttempts(c.env.DB, ipKey, now);
    await issueSession(c, secret, now);
    return c.body(null, 204);
  });

/** Behind the session middleware: enrol, list and remove this owner's passkeys. */
export const passkeySessionRoutes = new Hono<{ Bindings: Env }>()
  .post('/passkey/register/options', async (c) => {
    const secret = c.env.SESSION_SECRET;
    if (!secret) return c.json({ error: 'unauthorized' }, 401);
    const existing = await getDb(c.env.DB).select({ id: passkeys.id, transports: passkeys.transports }).from(passkeys);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: relyingParty(c).rpID,
      userName: USER_NAME,
      userDisplayName: RP_NAME,
      userID: USER_ID,
      attestationType: 'none',
      excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports ?? undefined })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      supportedAlgorithmIDs: ALGORITHMS,
      preferredAuthenticatorType: 'localDevice',
    });
    await setChallenge(c, secret, 'reg', options.challenge);
    return c.json(options);
  })
  .post('/passkey/register', async (c) => {
    const secret = c.env.SESSION_SECRET;
    if (!secret) return c.json({ error: 'unauthorized' }, 401);
    const parsed = RegisterBody.safeParse(await readJson(c, MAX_REGISTER_BYTES));
    const challenge = await takeChallenge(c, secret, 'reg');
    if (!parsed.success || !challenge) return c.json({ error: 'invalid' }, 400);

    const { rpID, origin } = relyingParty(c);
    let result: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
      result = await verifyRegistrationResponse({
        response: parsed.data.response as unknown as RegistrationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        supportedAlgorithmIDs: ALGORITHMS,
      });
    } catch {
      return c.json({ error: 'invalid_passkey' }, 400);
    }
    if (!result.verified) return c.json({ error: 'invalid_passkey' }, 400);

    const { credential } = result.registrationInfo;
    await getDb(c.env.DB)
      .insert(passkeys)
      .values({
        id: credential.id,
        publicKey: b64url(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports ?? null,
        name: parsed.data.name,
        createdAt: Date.now(),
      })
      .onConflictDoNothing();
    return c.json({ id: credential.id }, 201);
  })
  .get('/passkeys', async (c) => {
    const rows = await getDb(c.env.DB)
      .select({ id: passkeys.id, name: passkeys.name, createdAt: passkeys.createdAt, lastUsedAt: passkeys.lastUsedAt })
      .from(passkeys)
      .orderBy(passkeys.createdAt);
    return c.json(rows);
  })
  .delete('/passkeys/:id', async (c) => {
    await getDb(c.env.DB)
      .delete(passkeys)
      .where(eq(passkeys.id, c.req.param('id')));
    return c.body(null, 204);
  });
