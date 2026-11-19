# Passkey login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, per the owner's global rules). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One-touch fingerprint login on the phone with passkeys, the password staying as fallback.

**Architecture:** `@simplewebauthn/server` in the Worker verifies ceremonies; challenges ride in an HMAC-signed
short-lived cookie; public keys live in D1 `passkeys`. The web uses `@simplewebauthn/browser` from the login screen,
the post-login offer and a Configurações tile.

**Tech Stack:** Hono, Drizzle/D1, React, `@simplewebauthn/server@14.1.0`, `@simplewebauthn/browser@14.0.0` (exact).

**Spec:** `docs/superpowers/specs/2026-11-19-passkey-login-design.md`

## Global Constraints

- Public routes fail closed without `APP_PASSWORD_HASH` and `SESSION_SECRET`; JSON content type; body cap 4 KB.
- User verification required; resident key required; attestation `none`; algorithms `[-7, -257]`.
- RP ID = request hostname; expected origin = request origin; RP name `Sports`; user name `sports`.
- Challenge cookie `sports_wa`, 5 min, HttpOnly, `SameSite=Strict`, path `/api/auth/passkey`, cleared on use.
- No key material, credential ids or user agents in logs. Test data is synthetic.
- LF line endings; files in Portuguese UI copy as in the spec.

## Review Focus

- A challenge cookie made for registration used to log in (purpose mix-up) → rejected (test in Task 2).
- An expired or tampered challenge cookie → 400, never a session (Task 2).
- Login with a credential removed in Configurações → 401 `unknown_credential`, web clears its key (Tasks 2, 3).
- Failed passkey logins count toward the per-IP limit → the 6th returns 429 (Task 2).
- `startAuthentication` cancelled by the user (NotAllowedError) → quiet, password still usable, no error banner (Task 3).

---

### Task 1: Schema, migration and challenge cookie

**Files:** Modify `src/worker/db/schema.ts`; generate `migrations/0008_passkeys.sql` (+ meta) with
`pnpm drizzle-kit generate --name passkeys`; create `src/worker/auth/challenge.ts`; test in `tests/worker/auth.test.ts`.

**Produces:**
- `passkeys` table: `id text PK`, `publicKey text`, `counter integer`, `transports text (json)`, `name text`,
  `createdAt integer`, `lastUsedAt integer | null`.
- `signChallenge(secret, purpose: 'reg' | 'auth', challenge, nowMs): Promise<string>` and
  `readChallenge(secret, purpose, token, nowMs): Promise<string | null>`; `CHALLENGE_COOKIE = 'sports_wa'`,
  `CHALLENGE_TTL_S = 300`.

- [x] Test: round-trip returns the challenge; wrong purpose, expired, tampered and other secret return null.
- [x] Implement, schema + migration, test passes.

### Task 2: Passkey routes

**Files:** Create `src/worker/routes/passkey.ts`; wire in `src/worker/index.ts`; extract `reserve`, `clientKey`,
`LOGIN_LIMITS` reuse from `routes/auth.ts` (export a `checkLimits(db, ip, now)` / `clearLimits(db, ip, now)` pair used
by both logins); synthetic authenticator `tests/worker/fake-authenticator.ts`; tests `tests/worker/passkey.test.ts`.

**Produces (HTTP):** as in the spec, under `/api/auth/passkey/*` and `/api/auth/passkeys`.

- [x] Fake authenticator: P-256 key via WebCrypto, builds `RegistrationResponseJSON` (CBOR `none` attestation,
  COSE EC2 key) and `AuthenticationResponseJSON` (DER signature) for a given origin, rpId and challenge, with UV flag.
- [x] Tests: register then login → 204 + session cookie; list shows the device; delete → later login 401
  `unknown_credential`; wrong origin → 400; no challenge cookie → 400; reg cookie used for login → 400; login without
  secrets → 401; register/list/delete without session → 401; 5 failed logins then 429; counter and `lastUsedAt` update.
- [x] Implement, tests pass.

### Task 3: Web client and login screen

**Files:** Create `src/web/auth/passkey.ts`; modify `src/web/auth/LoginScreen.tsx`; tests in `tests/web/auth.test.tsx`.

**Produces:**
- `passkeySupported(): boolean`, `canOfferPasskey(): Promise<boolean>` (platform authenticator, no key, no "não"),
  `deviceName(ua: string): string`, `localPasskeyId(): string | null`, `declineOffer(): void`,
  `registerPasskey(): Promise<{ ok: true } | { ok: false; message: string }>`,
  `loginWithPasskey(): Promise<LoginResult | { ok: false; cancelled: true }>`,
  `listPasskeys()`, `removePasskey(id)`.
- [x] Tests (mock `@simplewebauthn/browser` and fetch): button shown only with a local key; tap → success enters;
  `unknown_credential` clears the key and shows the message; cancel shows nothing; after password success the offer
  appears when `canOfferPasskey`, "Agora não" stores the decline and enters, "Ativar" registers and enters.
- [x] Implement, tests pass.

### Task 4: Configurações tile

**Files:** Create `src/web/auth/PasskeySettings.tsx`; add to `SettingsPage` in `src/web/routes/pages.tsx`; tests in
`tests/web/auth.test.tsx`.

- [x] Tests: lists devices with "este aparelho"; Remover asks to confirm, then calls DELETE and drops the row (and the
  local key when it was this device); "Ativar neste aparelho" shown only when supported and not enrolled.
- [x] Implement, tests pass.

### Task 5: Verify

- [x] `pnpm test` and `pnpm typecheck` in `apps/sports`; check the login, offer and Configurações in the preview.
