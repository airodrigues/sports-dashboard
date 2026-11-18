/**
 * Sets the app password: writes APP_PASSWORD_HASH (PBKDF2) into .dev.vars.
 *   pnpm set-password                   → asks for the password (typing is hidden)
 *   pnpm set-password --keep-sessions   → keeps devices that are already signed in
 * By default SESSION_SECRET rotates too, so every device signed in with the old password has to log in again.
 * Passwords under 12 characters work locally but `pnpm deploy` refuses to publish them (unless --allow-weak).
 * `pnpm deploy` sends the hash to the Worker, so the password set here is the one that goes live.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../src/worker/auth/password';
import { parseDevVars, passwordChange, STRONG_MIN_LENGTH, upsertDevVars } from './devvars';

const file = path.resolve(import.meta.dirname, '../.dev.vars');
const args = process.argv.slice(2);
const keepSessions = args.includes('--keep-sessions');
const initial = args.includes('--initial');

/** Reads a line from the terminal without echoing it (falls back to plain stdin when piped). */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    if (!stdin.isTTY) {
      let data = '';
      stdin.setEncoding('utf8');
      stdin.on('data', (d) => (data += d));
      stdin.on('end', () => resolve(data.split(/\r?\n/)[0] ?? ''));
      return;
    }
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        process.stdout.write('\n');
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

// The password is never taken from the command line (it would land in the shell history).
// `--initial` is for the setup step only: the value comes from stdin.
const password = (await askHidden('Nova senha: ')).trim();
if (password.length < 4) {
  console.error('A senha precisa ter pelo menos 4 caracteres.');
  process.exit(1);
}

const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const vars = parseDevVars(text);
const updates: Record<string, string> = { APP_PASSWORD_HASH: await hashPassword(password), ...passwordChange(vars, { length: password.length, keepSessions, initial }) };
writeFileSync(file, upsertDevVars(text, updates));

console.log('Senha atualizada em apps/sports/.dev.vars.');
if (updates.SESSION_SECRET) console.log('Todos os aparelhos conectados vão precisar entrar de novo.');
if (password.length < STRONG_MIN_LENGTH)
  console.log(`Atenção: senha com menos de ${STRONG_MIN_LENGTH} caracteres. Funciona no computador, mas o \`pnpm deploy\` não publica com ela.`);
console.log('Reinicie o servidor local para valer. Na publicação, `pnpm deploy` envia a senha nova para a Cloudflare.');
