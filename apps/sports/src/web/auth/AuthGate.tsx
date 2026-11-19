import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ThemeToggle } from '../features/settings/ThemeChoice';
import { LoginScreen } from './LoginScreen';
import { checkSession, onUnauthorized, type SessionState } from './session';

/**
 * Shows the app only with a session. Checks once on load and again whenever the API reports 401.
 * Offline, the session can't be checked: the cached app stays visible.
 */
export function AuthGate({
  children,
  onSignedIn,
  onSignedOut,
}: {
  children: ReactNode;
  onSignedIn?: () => void;
  /** Called whenever the session is found missing: wipe this device's cached data. */
  onSignedOut?: () => void;
}) {
  const [state, setState] = useState<'checking' | SessionState>('checking');
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;
  useEffect(() => {
    let alive = true;
    const out = () => {
      signedOut.current?.();
      setState('out');
    };
    void checkSession().then((s) => {
      if (!alive) return;
      if (s === 'out') out();
      else setState('in');
    });
    const off = onUnauthorized(out);
    return () => {
      alive = false;
      off();
    };
  }, []);
  if (state === 'checking') return <div className="min-h-dvh" aria-busy="true" />;
  if (state === 'out')
    return (
      <>
        <LoginScreen
          onSuccess={() => {
            setState('in');
            onSignedIn?.();
          }}
        />
        {/* The theme switch is on every screen, the login included (top right, clear of the notch). */}
        <ThemeToggle className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-20" />
      </>
    );
  return children;
}
