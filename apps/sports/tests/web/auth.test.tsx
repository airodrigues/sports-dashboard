import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGate } from '../../src/web/auth/AuthGate';
import { LoginScreen } from '../../src/web/auth/LoginScreen';
import { notifyUnauthorized } from '../../src/web/auth/session';

const respond = (status: number, body?: unknown) => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe('LoginScreen', () => {
  const submit = (password: string) => {
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: password } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  };

  it('says the password is wrong on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(() => respond(401, { error: 'wrong_password' })));
    render(<LoginScreen onSuccess={() => {}} />);
    submit('errada');
    expect(await screen.findByRole('alert')).toHaveTextContent('Senha incorreta.');
  });

  it('shows the remaining lockout time on 429', async () => {
    vi.stubGlobal('fetch', vi.fn(() => respond(429, { error: 'locked', retryAfterS: 540 })));
    render(<LoginScreen onSuccess={() => {}} />);
    submit('qualquer');
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente de novo em 9 min.');
  });

  it('posts the password as JSON and calls onSuccess on 204', async () => {
    const fetchMock = vi.fn(() => respond(204));
    vi.stubGlobal('fetch', fetchMock);
    const onSuccess = vi.fn();
    render(<LoginScreen onSuccess={onSuccess} />);
    submit('zonas');
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({ password: 'zonas' });
  });

  it('helps password managers: hidden username and current-password autocomplete', () => {
    render(<LoginScreen onSuccess={() => {}} />);
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'current-password');
    expect(document.querySelector('input[autocomplete="username"]')).not.toBeNull();
  });
});

describe('AuthGate', () => {
  const app = <p>painel</p>;

  it('shows the login without a session', async () => {
    vi.stubGlobal('fetch', vi.fn(() => respond(401)));
    render(<AuthGate>{app}</AuthGate>);
    expect(await screen.findByLabelText('Senha')).toBeInTheDocument();
    expect(screen.queryByText('painel')).not.toBeInTheDocument();
  });

  it('shows the app with a session', async () => {
    vi.stubGlobal('fetch', vi.fn(() => respond(204)));
    render(<AuthGate>{app}</AuthGate>);
    expect(await screen.findByText('painel')).toBeInTheDocument();
  });

  it('shows the cached app when offline instead of asking for the password', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    render(<AuthGate>{app}</AuthGate>);
    expect(await screen.findByText('painel')).toBeInTheDocument();
  });

  it('brings the login back when the API later answers 401', async () => {
    vi.stubGlobal('fetch', vi.fn(() => respond(204)));
    render(<AuthGate>{app}</AuthGate>);
    await screen.findByText('painel');
    act(() => notifyUnauthorized());
    expect(await screen.findByLabelText('Senha')).toBeInTheDocument();
  });
});
