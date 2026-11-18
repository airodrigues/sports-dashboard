/** Helpers for apps/sports/.dev.vars (git-ignored): the local source of the Worker's secrets. */

export function parseDevVars(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
    if (m) out[m[1]!] = m[2]!.trim();
  }
  return out;
}

/** Replaces existing KEY= lines in place and appends missing keys; everything else is kept as is. */
export function upsertDevVars(text: string, values: Record<string, string>): string {
  const pending = new Map(Object.entries(values));
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/).map((line) => {
    const m = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (m && pending.has(m[1]!)) {
      const v = pending.get(m[1]!)!;
      pending.delete(m[1]!);
      return `${m[1]}=${v}`;
    }
    return line;
  });
  for (const [k, v] of pending) lines.push(`${k}=${v}`);
  return `${lines.filter((l, i) => l !== '' || i < lines.length - 1).join('\n')}\n`;
}

/** Production secrets, in push order. AUTH_BYPASS and anything else never leave the machine. */
const PROD_SECRETS = ['GARMIN_PERSONAL_API_KEY', 'APP_PASSWORD_HASH', 'SESSION_SECRET'] as const;

export function secretsToPush(vars: Record<string, string>): string[] {
  return PROD_SECRETS.filter((k) => Boolean(vars[k]));
}

/** Below this length a password is fine locally but blocked from publishing (unless --allow-weak). */
export const STRONG_MIN_LENGTH = 12;

function randomSecret(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * .dev.vars updates for a password change (besides the hash). The session secret rotates by default,
 * so every session opened with the previous password ends; `keepSessions` opts out.
 */
export function passwordChange(
  vars: Record<string, string>,
  opts: { length: number; keepSessions?: boolean; initial?: boolean },
): Record<string, string> {
  const out: Record<string, string> = {
    APP_PASSWORD_WEAK: opts.length < STRONG_MIN_LENGTH ? '1' : '0',
    APP_PASSWORD_INITIAL: opts.initial ? '1' : '0',
  };
  if (!vars.SESSION_SECRET || !opts.keepSessions) out.SESSION_SECRET = randomSecret();
  return out;
}

/** Reasons not to publish: no password, the initial one, or a weak one (unless explicitly allowed). */
export function publishBlockers(vars: Record<string, string>, opts: { allowWeak?: boolean }): string[] {
  if (!vars.APP_PASSWORD_HASH || !vars.SESSION_SECRET) return ['missing'];
  if (vars.APP_PASSWORD_INITIAL === '1') return ['initial'];
  if (vars.APP_PASSWORD_WEAK === '1' && !opts.allowWeak) return ['weak'];
  return [];
}

/** Commands of `pnpm deploy`, in order. Secrets go through stdin (`input`), never on the command line. */
export function deployPlan(vars: Record<string, string>): { cmd: string; input?: string }[] {
  return [
    { cmd: 'pnpm exec vite build' },
    ...secretsToPush(vars).map((k) => ({ cmd: `pnpm exec wrangler secret put ${k}`, input: vars[k] })),
    { cmd: 'pnpm exec wrangler d1 migrations apply sports-db --remote' },
    { cmd: 'pnpm exec wrangler deploy' },
  ];
}
