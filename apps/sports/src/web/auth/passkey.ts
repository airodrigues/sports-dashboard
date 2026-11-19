import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  sendSignal,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';

/**
 * Fingerprint login (passkeys). This device remembers the id of its own passkey so the login screen
 * knows to offer the fingerprint; it is not health data, so signing out keeps it.
 */
const LOCAL_KEY = 'sports-passkey';
const OFFER_KEY = 'sports-passkey-offer';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the offer just comes back */
  }
}

/** Hint for a device known to hold a passkey whose id it does not know yet. */
const PRESENT_UNKNOWN_ID = 'present';

export const localPasskeyId = () => read(LOCAL_KEY);
export const forgetLocalPasskey = () => write(LOCAL_KEY, null);
export const declineOffer = () => write(OFFER_KEY, 'no');

export function passkeySupported(): boolean {
  try {
    return browserSupportsWebAuthn();
  } catch {
    return false;
  }
}

/** Phone or computer with built-in biometrics, not enrolled yet, and the owner never said "agora não". */
export async function canOfferPasskey(): Promise<boolean> {
  if (!passkeySupported() || localPasskeyId() || read(OFFER_KEY) === 'no') return false;
  try {
    return await platformAuthenticatorIsAvailable();
  } catch {
    return false;
  }
}

/** "Android · Chrome", "iPhone · Safari", … from the user agent. */
export function deviceName(ua: string): string {
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : null;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari/.test(ua)
            ? 'Safari'
            : null;
  return [os, browser].filter(Boolean).join(' · ') || 'Aparelho';
}

/** The owner closed the biometric prompt: not an error worth a message. */
const cancelled = (e: unknown) => e instanceof Error && (e.name === 'NotAllowedError' || e.name === 'AbortError');

const post = (path: string, body: unknown) =>
  fetch(path, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** `message: null` means the owner cancelled: show nothing. */
export type PasskeyResult = { ok: true } | { ok: false; message: string | null };

const OFFLINE = 'Sem conexão. Verifique a internet e tente de novo.';

export async function loginWithPasskey(): Promise<PasskeyResult> {
  try {
    const o = await post('/api/auth/passkey/login/options', {});
    if (!o.ok) return { ok: false, message: `Não foi possível entrar agora (erro ${o.status}).` };
    let response;
    try {
      response = await startAuthentication({ optionsJSON: await o.json() });
    } catch (e) {
      return { ok: false, message: cancelled(e) ? null : 'A digital não funcionou. Tente de novo ou entre com a senha.' };
    }
    const r = await post('/api/auth/passkey/login', { response });
    if (r.status === 204) {
      write(LOCAL_KEY, response.id);
      return { ok: true };
    }
    const { error, retryAfterS = 60 } = (await r.json().catch(() => ({}))) as { error?: string; retryAfterS?: number };
    if (error === 'unknown_credential') {
      forgetLocalPasskey();
      void sendSignal({ signalName: 'unknownCredential', rpID: location.hostname, credentialID: response.id }).catch(() => {});
      return { ok: false, message: 'Esta digital não está mais cadastrada. Entre com a senha.' };
    }
    if (r.status === 429)
      return { ok: false, message: `Muitas tentativas. Tente de novo em ${Math.max(1, Math.ceil(retryAfterS / 60))} min.` };
    return { ok: false, message: 'A digital não foi aceita. Tente de novo ou entre com a senha.' };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}

/** Enrols this device (needs a session and a tap: browsers open the prompt only from a user gesture). */
export async function registerPasskey(): Promise<PasskeyResult> {
  try {
    const o = await post('/api/auth/passkey/register/options', {});
    if (!o.ok) return { ok: false, message: `Não foi possível ativar agora (erro ${o.status}).` };
    let response;
    try {
      response = await startRegistration({ optionsJSON: await o.json() });
    } catch (e) {
      if (cancelled(e)) return { ok: false, message: null };
      if ((e as { code?: string }).code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
        // The phone already holds one (synced, or site data was cleared): offer the fingerprint at login.
        // Its id is learned at the next fingerprint login.
        if (!localPasskeyId()) write(LOCAL_KEY, PRESENT_UNKNOWN_ID);
        return { ok: false, message: 'Este aparelho já tem a digital cadastrada.' };
      }
      return { ok: false, message: 'Não foi possível ativar a digital neste aparelho.' };
    }
    const r = await post('/api/auth/passkey/register', { response, name: deviceName(navigator.userAgent) });
    if (r.status !== 201) return { ok: false, message: `Não foi possível ativar agora (erro ${r.status}).` };
    const { id } = (await r.json()) as { id: string };
    write(LOCAL_KEY, id);
    return { ok: true };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}
