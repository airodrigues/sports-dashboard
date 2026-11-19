import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wa = vi.hoisted(() => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  platformAuthenticatorIsAvailable: vi.fn(() => Promise.resolve(true)),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
  sendSignal: vi.fn(() => Promise.resolve(undefined)),
}));
vi.mock('@simplewebauthn/browser', () => wa);

import { PasskeySettings } from '../../src/web/auth/PasskeySettings';
import { LoginScreen } from '../../src/web/auth/LoginScreen';
import { deviceName } from '../../src/web/auth/passkey';

type Route = (init: RequestInit | undefined) => Response | Promise<Response>;
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

/** fetch stub answering by "METHOD path"; records every call. */
function serve(routes: Record<string, Route>) {
  const f = vi.fn((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const r = routes[key];
    if (!r) throw new Error(`unexpected ${key}`);
    return Promise.resolve(r(init));
  });
  vi.stubGlobal('fetch', f);
  return f;
}

/** In-memory Web Storage: Node's own global localStorage shadows jsdom's and is unusable here. */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  wa.browserSupportsWebAuthn.mockReturnValue(true);
  wa.platformAuthenticatorIsAvailable.mockResolvedValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const passwordLogin = () => {
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'zonas' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};

describe('passkey login on the login screen', () => {
  it('offers the fingerprint only on a device that enrolled one', () => {
    const { unmount } = render(<LoginScreen onSuccess={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Entrar com a digital' })).not.toBeInTheDocument();
    unmount();
    localStorage.setItem('sports-passkey', 'cred-1');
    render(<LoginScreen onSuccess={() => {}} />);
    expect(screen.getByRole('button', { name: 'Entrar com a digital' })).toBeInTheDocument();
  });

  it('signs in with the fingerprint', async () => {
    localStorage.setItem('sports-passkey', 'cred-1');
    const f = serve({
      'POST /api/auth/passkey/login/options': () => json(200, { challenge: 'ch' }),
      'POST /api/auth/passkey/login': () => json(204),
    });
    wa.startAuthentication.mockResolvedValue({ id: 'cred-1' });
    const onSuccess = vi.fn();
    render(<LoginScreen onSuccess={onSuccess} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com a digital' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(wa.startAuthentication).toHaveBeenCalledWith({ optionsJSON: { challenge: 'ch' } });
    const body = JSON.parse(String((f.mock.calls[1]![1] as RequestInit).body));
    expect(body).toEqual({ response: { id: 'cred-1' } });
  });

  it('forgets a passkey the server no longer knows and asks for the password', async () => {
    localStorage.setItem('sports-passkey', 'cred-1');
    serve({
      'POST /api/auth/passkey/login/options': () => json(200, { challenge: 'ch' }),
      'POST /api/auth/passkey/login': () => json(401, { error: 'unknown_credential' }),
    });
    wa.startAuthentication.mockResolvedValue({ id: 'cred-1' });
    render(<LoginScreen onSuccess={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com a digital' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta digital não está mais cadastrada. Entre com a senha.');
    expect(localStorage.getItem('sports-passkey')).toBeNull();
    expect(wa.sendSignal).toHaveBeenCalledWith({ signalName: 'unknownCredential', rpID: location.hostname, credentialID: 'cred-1' });
    expect(screen.queryByRole('button', { name: 'Entrar com a digital' })).not.toBeInTheDocument();
  });

  it('stays quiet when the owner cancels the biometric prompt', async () => {
    localStorage.setItem('sports-passkey', 'cred-1');
    serve({ 'POST /api/auth/passkey/login/options': () => json(200, { challenge: 'ch' }) });
    wa.startAuthentication.mockRejectedValue(Object.assign(new Error('cancelled'), { name: 'NotAllowedError' }));
    render(<LoginScreen onSuccess={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com a digital' }));
    await waitFor(() => expect(wa.startAuthentication).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar com a digital' })).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('offer after a password login', () => {
  it('offers the fingerprint; "Agora não" remembers and goes in', async () => {
    serve({ 'POST /api/auth/login': () => json(204) });
    const onSuccess = vi.fn();
    render(<LoginScreen onSuccess={onSuccess} />);
    passwordLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(screen.getByText('Entrar com a digital da próxima vez')).toBeInTheDocument();
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(localStorage.getItem('sports-passkey-offer')).toBe('no');
  });

  it('"Ativar" enrols this device, remembers it and goes in', async () => {
    const f = serve({
      'POST /api/auth/login': () => json(204),
      'POST /api/auth/passkey/register/options': () => json(200, { challenge: 'rc' }),
      'POST /api/auth/passkey/register': () => json(201, { id: 'cred-9' }),
    });
    wa.startRegistration.mockResolvedValue({ id: 'cred-9' });
    const onSuccess = vi.fn();
    render(<LoginScreen onSuccess={onSuccess} />);
    passwordLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(wa.startRegistration).toHaveBeenCalledWith({ optionsJSON: { challenge: 'rc' } });
    expect(JSON.parse(String((f.mock.calls[2]![1] as RequestInit).body))).toEqual({ response: { id: 'cred-9' }, name: expect.any(String) });
    expect(localStorage.getItem('sports-passkey')).toBe('cred-9');
  });

  it('remembers a device that already holds a passkey, and learns its id at the next fingerprint login', async () => {
    serve({
      'POST /api/auth/login': () => json(204),
      'POST /api/auth/passkey/register/options': () => json(200, { challenge: 'rc' }),
      'POST /api/auth/passkey/login/options': () => json(200, { challenge: 'ch' }),
      'POST /api/auth/passkey/login': () => json(204),
    });
    wa.startRegistration.mockRejectedValue(Object.assign(new Error('dup'), { name: 'InvalidStateError', code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' }));
    const onSuccess = vi.fn();
    const { unmount } = render(<LoginScreen onSuccess={onSuccess} />);
    passwordLogin();
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(localStorage.getItem('sports-passkey')).toBeTruthy();
    unmount();
    wa.startAuthentication.mockResolvedValue({ id: 'cred-7' });
    const again = vi.fn();
    render(<LoginScreen onSuccess={again} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com a digital' }));
    await waitFor(() => expect(again).toHaveBeenCalled());
    expect(localStorage.getItem('sports-passkey')).toBe('cred-7');
  });

  it('goes straight in without a platform authenticator, after a "não", or when already enrolled', async () => {
    serve({ 'POST /api/auth/login': () => json(204) });
    for (const setup of [
      () => wa.platformAuthenticatorIsAvailable.mockResolvedValue(false),
      () => localStorage.setItem('sports-passkey-offer', 'no'),
      () => localStorage.setItem('sports-passkey', 'cred-1'),
    ]) {
      localStorage.clear();
      wa.platformAuthenticatorIsAvailable.mockResolvedValue(true);
      setup();
      const onSuccess = vi.fn();
      const { unmount } = render(<LoginScreen onSuccess={onSuccess} />);
      passwordLogin();
      await waitFor(() => expect(onSuccess).toHaveBeenCalled());
      expect(screen.queryByRole('button', { name: 'Ativar' })).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe('Configurações: Entrar com a digital', () => {
  const rows = [
    { id: 'cred-1', name: 'Android · Chrome', createdAt: Date.UTC(2026, 10, 19), lastUsedAt: null },
    { id: 'cred-2', name: 'iPhone · Safari', createdAt: Date.UTC(2026, 10, 10), lastUsedAt: Date.UTC(2026, 10, 18) },
  ];

  it('lists devices and marks this one', async () => {
    localStorage.setItem('sports-passkey', 'cred-1');
    serve({ 'GET /api/auth/passkeys': () => json(200, rows) });
    render(<PasskeySettings />);
    expect(await screen.findByText('Android · Chrome')).toBeInTheDocument();
    expect(screen.getByText('iPhone · Safari')).toBeInTheDocument();
    expect(screen.getByText('este aparelho')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ativar neste aparelho' })).not.toBeInTheDocument();
  });

  it('removes a device after confirming, and forgets it when it is this one', async () => {
    localStorage.setItem('sports-passkey', 'cred-1');
    const f = serve({ 'GET /api/auth/passkeys': () => json(200, rows), 'DELETE /api/auth/passkeys/cred-1': () => json(204) });
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remover Android · Chrome' }));
    expect(f.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => expect(screen.queryByText('Android · Chrome')).not.toBeInTheDocument());
    expect(localStorage.getItem('sports-passkey')).toBeNull();
    expect(screen.getByText('iPhone · Safari')).toBeInTheDocument();
  });

  it('enrols this device from Configurações', async () => {
    let list = [rows[1]!];
    serve({
      'GET /api/auth/passkeys': () => json(200, list),
      'POST /api/auth/passkey/register/options': () => json(200, { challenge: 'rc' }),
      'POST /api/auth/passkey/register': () => {
        list = [...list, rows[0]!];
        return json(201, { id: 'cred-1' });
      },
    });
    wa.startRegistration.mockResolvedValue({ id: 'cred-1' });
    render(<PasskeySettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar neste aparelho' }));
    expect(await screen.findByText('este aparelho')).toBeInTheDocument();
    expect(localStorage.getItem('sports-passkey')).toBe('cred-1');
  });

  it('says so when this browser has no passkey support', async () => {
    wa.browserSupportsWebAuthn.mockReturnValue(false);
    serve({ 'GET /api/auth/passkeys': () => json(200, []) });
    render(<PasskeySettings />);
    expect(await screen.findByText('Nenhum aparelho cadastrado.')).toBeInTheDocument();
    expect(screen.getByText('Este navegador não aceita entrar com a digital.')).toBeInTheDocument();
  });
});

describe('deviceName', () => {
  it('names the device from the user agent', () => {
    expect(deviceName('Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe('Android · Chrome');
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1')).toBe('iPhone · Safari');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Windows · Edge');
    expect(deviceName('?')).toBe('Aparelho');
  });
});
