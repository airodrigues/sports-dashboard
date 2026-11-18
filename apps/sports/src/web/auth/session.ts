/** Tiny auth event bus: the API client reports 401s, the gate listens and shows the login again. */
type Listener = () => void;
const listeners = new Set<Listener>();

export function onUnauthorized(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyUnauthorized(): void {
  for (const fn of listeners) fn();
}

export type SessionState = 'in' | 'out';

/**
 * 204 → in. Any other answer (401, 5xx, 429) → out. Only a network failure (offline) counts as in,
 * so the cached app stays usable on a device that was already signed in.
 */
export async function checkSession(): Promise<SessionState> {
  try {
    const r = await fetch('/api/auth/session', { credentials: 'include' });
    return r.status === 204 ? 'in' : 'out';
  } catch {
    return 'in';
  }
}

export type LoginResult = { ok: true } | { ok: false; message: string };

export async function login(password: string): Promise<LoginResult> {
  let r: Response;
  try {
    r = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  } catch {
    return { ok: false, message: 'Sem conexão. Verifique a internet e tente de novo.' };
  }
  if (r.status === 204) return { ok: true };
  if (r.status === 429) {
    const { retryAfterS = 60 } = (await r.json().catch(() => ({}))) as { retryAfterS?: number };
    return { ok: false, message: `Muitas tentativas. Tente de novo em ${Math.max(1, Math.ceil(retryAfterS / 60))} min.` };
  }
  if (r.status === 401) return { ok: false, message: 'Senha incorreta.' };
  if (r.status === 400) return { ok: false, message: 'Digite a senha.' };
  return { ok: false, message: `Não foi possível entrar agora (erro ${r.status}).` };
}

/** True only when the server cleared the session cookie (offline sign-out would leave it in place). */
export async function logout(): Promise<boolean> {
  try {
    const r = await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' } });
    return r.ok || r.status === 401;
  } catch {
    return false;
  }
}
