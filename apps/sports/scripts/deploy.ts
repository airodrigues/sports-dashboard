/**
 * Build, push the secrets from .dev.vars, apply remote D1 migrations, then deploy.
 * Refuses to publish without a password, with the initial password, or with a weak one (unless --allow-weak).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { deployPlan, parseDevVars, publishBlockers, STRONG_MIN_LENGTH } from './devvars';

const root = path.resolve(import.meta.dirname, '..');
const file = path.join(root, '.dev.vars');
const vars = existsSync(file) ? parseDevVars(readFileSync(file, 'utf8')) : {};

const MESSAGES: Record<string, string> = {
  missing: 'Defina a senha antes de publicar: pnpm set-password',
  initial: 'Você ainda está com a senha inicial. Troque antes de publicar: pnpm set-password',
  weak: `A senha tem menos de ${STRONG_MIN_LENGTH} caracteres. Troque (pnpm set-password) ou, se tiver certeza, rode pnpm deploy --allow-weak`,
};
const blockers = publishBlockers(vars, { allowWeak: process.argv.includes('--allow-weak') });
if (blockers.length) {
  for (const b of blockers) console.error(MESSAGES[b]);
  process.exit(1);
}

for (const step of deployPlan(vars)) {
  console.log(`→ ${step.cmd}`);
  const r = spawnSync(step.cmd, { cwd: root, shell: true, stdio: step.input === undefined ? 'inherit' : ['pipe', 'inherit', 'inherit'], input: step.input });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
