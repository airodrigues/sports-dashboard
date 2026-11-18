/**
 * Sets the app password: writes APP_PASSWORD_HASH (PBKDF2) into .dev.vars and creates SESSION_SECRET if missing.
 *   pnpm set-password                 → asks for the password
 *   pnpm set-password "nova senha"    → uses the argument
 *   pnpm set-password --logout-all    → also rotates SESSION_SECRET (every open session ends)
 * `pnpm deploy` sends both to the Worker as secrets, so the password set here is the one that goes live.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { b64url, hashPassword } from '../src/worker/auth/password';
import { parseDevVars, upsertDevVars } from './devvars';

const file = path.resolve(import.meta.dirname, '../.dev.vars');
const args = process.argv.slice(2);
const logoutAll = args.includes('--logout-all');
let password = args.find((a) => !a.startsWith('--'));

if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = (await rl.question('Nova senha: ')).trim();
  rl.close();
}
if (!password || password.length < 4) {
  console.error('A senha precisa ter pelo menos 4 caracteres.');
  process.exit(1);
}

const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const vars = parseDevVars(text);
const updates: Record<string, string> = { APP_PASSWORD_HASH: await hashPassword(password) };
if (!vars.SESSION_SECRET || logoutAll) updates.SESSION_SECRET = b64url(crypto.getRandomValues(new Uint8Array(32)));
writeFileSync(file, upsertDevVars(text, updates));

console.log('Senha atualizada em apps/sports/.dev.vars.');
if (updates.SESSION_SECRET) console.log(logoutAll ? 'Todas as sessões abertas foram encerradas.' : 'Chave de sessão criada.');
console.log('Reinicie o servidor local para valer. Na publicação, `pnpm deploy` envia a senha nova para a Cloudflare.');
