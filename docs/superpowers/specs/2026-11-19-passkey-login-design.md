# Fingerprint login with passkeys: design

**Status:** approved by the owner ("pode fazer"); the open question on device removal fell to my recommendation · **Date:** 19/11/2026

## Why

On the phone, typing the password (or even going through the password manager) is one step too many. After the first
password login the app offers "Entrar com a digital da próxima vez"; from then on, the login screen opens with the
phone's biometrics. The password stays as the fallback and keeps working everywhere.

- **Goals:** one-touch login on a phone that has enrolled; list and remove enrolled devices in Configurações.
- **Non-goals:** usernames, more than one person, passwordless-only mode, syncing passkeys between devices (the phone's
  password manager may do that on its own).
- **Anti-goals:** an unauthenticated route that writes to D1 or leaks data; a passkey path that skips the attempt limit;
  a biometric prompt that fires on its own; logging or committing any key material.

## Approaches

- **A — `@simplewebauthn/server` + `@simplewebauthn/browser` (chosen).** The most used WebAuthn library, runtime-agnostic
  (runs on Workers), handles every encoding detail. Costs a few hundred KB in the Worker bundle; verification is well
  under 1 ms of CPU.
- **B — hand-rolled on WebCrypto.** No dependency, but DER-to-raw signature conversion, authData parsing and the
  security checks are exactly where mistakes hide.

## Decisions

- **Removing a device does not sign it out** (my call; the owner didn't pick). The session stays the stateless signed
  cookie. Removing only stops future fingerprint logins. `pnpm set-password` rotates `SESSION_SECRET` by default
  (`--keep-sessions` opts out), which signs every device out but leaves passkeys enrolled: fully ejecting a device takes
  "Remover" plus `pnpm set-password`.
- **Sign-out keeps the passkey:** the next login on that phone is one touch.
- **Credentials:** D1 table `passkeys` (migration 0008):
  `id` (credential id, b64url, PK), `public_key` (b64url), `counter`, `transports` (JSON text), `name`, `created_at`,
  `last_used_at` (nullable). Only public keys are stored.
- **Challenges are stateless:** an HMAC-signed (`SESSION_SECRET`) short-lived HttpOnly cookie `sports_wa`
  = `<purpose>.<challenge>.<exp>.<sig>`, 5 minutes, cleared on use. So the public endpoints never write to D1 before
  a successful verification.
- **Relying party:** RP ID = request hostname, expected origin = request origin. User verification **required**;
  discoverable credential (resident key required), attestation `none`, algorithms ES256 and RS256.
- **Routes:**
  - public (before the session middleware, fail closed without the secrets, JSON content type, 4 KB body cap):
    - `POST /api/auth/passkey/login/options` → options (empty `allowCredentials`) + challenge cookie;
    - `POST /api/auth/passkey/login` → verify against the stored key, bump counter and `last_used_at`, issue the
      session (204). Counts against the same per-IP and global attempt limits as the password; success clears the IP
      counter. Unknown credential → 401 `{error:'unknown_credential'}`.
  - behind the session:
    - `POST /api/auth/passkey/register/options` → options (excludes already registered ids) + challenge cookie;
    - `POST /api/auth/passkey/register {response, name}` → verify and store; 201 `{id}`;
    - `GET /api/auth/passkeys` → `[{id, name, createdAt, lastUsedAt}]`;
    - `DELETE /api/auth/passkeys/:id` → 204.
- **Web:**
  - this device remembers its own credential id in `localStorage['sports-passkey']` (not wiped on sign-out: it is not
    health data);
  - **login screen:** with that key and WebAuthn support, a "Entrar com a digital" button sits above the password form;
    a tap opens the biometric prompt. If the server says the credential is gone, the key is cleared, the phone is told
    (`PublicKeyCredential.signalUnknownCredential` when available) and the message asks for the password;
  - **offer after a password login:** when the device has a platform authenticator, no passkey key and no
    "agora não" (`localStorage['sports-passkey-offer']='no'`), the login card turns into "Entrar com a digital da
    próxima vez" with **Ativar** and **Agora não**. Any failure just lets the owner in (Configurações shows the
    message on a retry). A computer with Windows Hello gets the offer too. If the phone already holds a passkey for
    the site, the hint is set anyway and the real id is learned at the next fingerprint login;
  - **Configurações**, tile "Entrar com a digital": the device list (name, created, last used, "este aparelho"),
    **Remover** per row with a confirm step, and **Ativar neste aparelho** when supported and not enrolled;
  - device name comes from the user agent ("Android · Chrome", "iPhone · Safari", …).

## Constraints

- A passkey is bound to the domain: one made on localhost is not valid in production, and one made on `*.workers.dev`
  is lost if the app moves to a custom domain. The real fingerprint test happens on the phone after deploy.
- D1: one batch is a transaction; at most 100 parameters per statement.

## Done when

- Worker tests with a synthetic software authenticator (WebCrypto P-256): register, login, wrong origin/challenge,
  unknown credential, removed credential, limits, fail closed, routes behind the session.
- Web tests with `navigator.credentials` mocked: passkey button, offer and "agora não", Configurações list and remove.
- `pnpm test` and `pnpm typecheck` green; screens checked in the browser preview.
