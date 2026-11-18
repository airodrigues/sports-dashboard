export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  GARMIN_PERSONAL_API_KEY: string;
  /** pbkdf2$<iterations>$<salt>$<hash>, written by `pnpm set-password`. */
  APP_PASSWORD_HASH?: string;
  /** HMAC key for the session cookie (32 random bytes, base64url). */
  SESSION_SECRET?: string;
  /** Automated tests only: skips the session check. Never set in .dev.vars or production. */
  AUTH_BYPASS?: string;
}
