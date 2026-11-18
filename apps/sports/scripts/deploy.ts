/**
 * Build, push the secrets from .dev.vars to the Worker, then deploy.
 * Secrets pushed: GARMIN_PERSONAL_API_KEY, APP_PASSWORD_HASH, SESSION_SECRET (only those that are set).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseDevVars, secretsToPush } from './devvars';

const root = path.resolve(import.meta.dirname, '..');
const run = (cmd: string, input?: string) => {
  const r = spawnSync(cmd, { cwd: root, shell: true, stdio: input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit'], input });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const file = path.join(root, '.dev.vars');
const vars = existsSync(file) ? parseDevVars(readFileSync(file, 'utf8')) : {};
if (!vars.APP_PASSWORD_HASH || !vars.SESSION_SECRET) {
  console.error('Defina a senha antes de publicar: pnpm set-password');
  process.exit(1);
}

run('pnpm exec vite build');
for (const key of secretsToPush(vars)) {
  console.log(`Enviando segredo ${key}…`);
  run(`pnpm exec wrangler secret put ${key}`, vars[key]);
}
run('pnpm exec wrangler deploy');
