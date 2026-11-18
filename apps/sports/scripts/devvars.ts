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
