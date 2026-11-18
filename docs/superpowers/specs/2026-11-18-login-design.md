# Login with animated entry screen: design

**Status:** approved in conversation (approach A; the owner delegated the animation concept) · **Date:** 18/11/2026

## Why

The site will go on the internet. The owner wants a password to get in, with no sign-up, and an entry screen
with a "super animation" that serves as the app's introduction. The initial password is simple and goes to the owner in the chat.
He changes it locally, and when it is deployed the new one stays valid.

## Decision: our login replaces Cloudflare Access (A)

- **One login only:** the animated screen is the way in. Access, `accessMiddleware`, `jose` (if nothing else uses it),
  `CF_ACCESS_*` and `/api/login` all leave.
- **Anti-goals:**
  - a password stored in plain text or in git;
  - a login with no attempt limit;
  - an unauthenticated route that leaks data;
  - an animation that blocks typing or drains the phone's battery.

## Server

- **Password hash:**
  - `APP_PASSWORD_HASH = pbkdf2$<iterations>$<salt b64url>$<hash b64url>`;
  - PBKDF2-SHA256, 32-byte hash, 16-byte salt;
  - **30,000 iterations** (measured at about 5 ms of CPU; the free plan allows 10 ms per request);
  - the iteration count lives in the string, so it can go up later;
  - comparison in constant time.
- **Session:**
  - cookie `sports_session = <expUnix>.<HMAC-SHA256(exp, SESSION_SECRET) b64url>`;
  - `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=30 days`;
  - `Secure` is dropped only on `http://localhost` (local dev).
- **Routes:**
  - `POST /api/auth/login {password}` → 204 plus the cookie, or 401 `{error:'wrong_password'}`, or 429 `{error:'locked', retryAfterS}`;
  - `POST /api/auth/logout` → 204 and clears the cookie;
  - `GET /api/auth/session` → 204 when logged in, or 401.
- **Middleware:**
  - applies to `/api/*`, except `/api/health` and `/api/auth/login`;
  - without a valid session it returns 401;
  - **fails closed**: without `APP_PASSWORD_HASH` and `SESSION_SECRET`, everything is 401;
  - `AUTH_BYPASS='true'` exists only for the automated tests.
- **Attempt limit (D1 table `login_attempts(key PK, window_start, count)`):**
  - **per IP** (`CF-Connecting-IP`): 5 mistakes in 15 min → 429 until the window ends;
  - **global**: 30 mistakes per hour → 429 for everyone, against IP rotation;
  - a correct login clears the counter for that IP.
- **Mutations:** `SameSite=Lax` plus the requirement of `content-type: application/json` on POST/PUT/DELETE in `/api/*`
  (CSRF; closes an earlier minor finding).

## Scripts and local-to-deploy flow

- **`pnpm set-password [senha]`:**
  - asks for the password (or takes it as an argument) and writes `APP_PASSWORD_HASH` into `apps/sports/.dev.vars` (git-ignored);
  - creates `SESSION_SECRET` (32 random bytes) if it does not exist;
  - changing the password **does not** change the secret, unless `--logout-all` is passed.
- **`pnpm deploy`** sends `APP_PASSWORD_HASH` and `SESSION_SECRET` from `.dev.vars` as Worker secrets (`wrangler secret put`) and publishes.
  The password changed locally is the one that goes live.
- **Initial password:** simple, set by me and given to the owner in the chat. The README says to change it before publishing.

## Web

- **Gate at the root:**
  - on load, `GET /api/auth/session`; on 401, show `LoginScreen` (route `/entrar`, outside the AppShell);
  - any later 401 from the API brings the login back (client-side navigation, no reload);
  - **offline**, the app does not ask for login: it shows the cached data, as today.
- **After a correct login:** a short exit animation, then it goes back to the page the user was on.
- **Logout:** a "Sair" button on the Settings page.
- **Login screen:**
  - a password field (with show/hide), an "Entrar" button and an error message in plain language;
  - the lockout shows the remaining time;
  - autofocus; `autocomplete="current-password"`, with a hidden username field so password managers save it.

## Animation: "Pulso"

- **Scene (three.js, lazy-loaded only on the login screen):**
  - about 7,000 particles form a 3D heart (parametric surface) in the heart-rate-zone colors, from blue to pink;
  - the heart turns slowly and **beats at the owner's resting heart rate**: the last value saved in the local cache, or 60 bpm by default;
  - behind it, faint dust and an ECG line crossing the screen in sync with the beat;
  - the mouse or finger slightly tilts the camera (parallax).
- **Typing:** each keystroke sends a light pulse through the particles.
- **Wrong password:** the heart gives a quick red flash and a shake.
- **Correct password:** the particles burst outward like a tunnel, the screen fades out and the panel comes in.
- **Performance and fallback:**
  - particle count scaled to screen size and `devicePixelRatio`, with `devicePixelRatio` capped at 2;
  - the animation pauses when the tab is hidden;
  - **reduced motion**: a single static frame (no loop), and the login works the same;
  - without WebGL: a static gradient with the title, and the login works the same.
- **Dependency:** `three`, exact version, loaded with `import()` only on this screen (it is not in the main bundle).

## Done when

- Without a session, any API call is 401 and the app shows the login; with the correct password it goes in.
- After 5 mistakes from the same IP, the 6th returns 429 with the time; the global limit works.
- `pnpm set-password` changes the password locally; `pnpm deploy` publishes the secrets.
- The animation runs smoothly on desktop and on the phone, and respects reduced motion and missing WebGL.
- Tests (hash, session, middleware, limit, login and logout, web gate) and typecheck pass; a final security review.
