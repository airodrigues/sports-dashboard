import { useEffect, useState, type ReactNode } from 'react';
import { LoginScreen } from './LoginScreen';
import { checkSession, onUnauthorized, type SessionState } from './session';

/**
 * Shows the app only with a session. Checks once on load and again whenever the API reports 401.
 * Offline, the session can't be checked: the cached app stays visible.
 */
export function AuthGate({ children, onSignedIn }: { children: ReactNode; onSignedIn?: () => void }) {
  const [state, setState] = useState<'checking' | SessionState>('checking');
  useEffect(() => {
    let alive = true;
    void checkSession().then((s) => alive && setState(s));
    const off = onUnauthorized(() => setState('out'));
    return () => {
      alive = false;
      off();
    };
  }, []);
  if (state === 'checking') return <div className="min-h-dvh" aria-busy="true" />;
  if (state === 'out')
    return (
      <LoginScreen
        onSuccess={() => {
          setState('in');
          onSignedIn?.();
        }}
      />
    );
  return children;
}
