import { Eye, EyeOff, Fingerprint, LoaderCircle } from 'lucide-react';
import { lazy, Suspense, useRef, useState, type FormEvent } from 'react';
import { canOfferPasskey, declineOffer, localPasskeyId, loginWithPasskey, passkeySupported, registerPasskey } from './passkey';
import { login } from './session';
import type { PulseController } from './pulse/types';

const PulseScene = lazy(() => import('./pulse/PulseScene'));

/** Resting heart rate the scene beats at: last value the dashboard saw on this device, else 60 bpm. */
function storedBpm(): number {
  try {
    const v = Number(localStorage.getItem('sports-rhr'));
    return v >= 35 && v <= 120 ? v : 60;
  } catch {
    return 60;
  }
}

const CARD =
  'w-full max-w-sm rounded-[var(--radius-tile)] border border-line bg-surface/55 p-5 shadow-glow backdrop-blur-xl';
const PRIMARY =
  'mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink text-base font-bold text-on-ink transition-colors hover:bg-ink-hover disabled:opacity-70';

/** Waits for the exit animation, but never longer than `capMs`. */
function within<T>(p: Promise<T> | undefined, capMs: number): Promise<void> {
  return Promise.race([p ?? Promise.resolve(), new Promise((r) => setTimeout(r, capMs))]).then(() => undefined);
}

export function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<false | 'password' | 'passkey'>(false);
  const [hasPasskey, setHasPasskey] = useState(() => passkeySupported() && !!localPasskeyId());
  /** After a password login: offer to enrol this device before going in. */
  const [offer, setOffer] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scene = useRef<PulseController | null>(null);
  const [bpm] = useState(storedBpm);

  async function enter() {
    setLeaving(true);
    await within(scene.current?.enter(), 1400);
    onSuccess();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy('password');
    setError(null);
    const r = await login(password);
    if (r.ok) {
      if (await canOfferPasskey()) setOffer(true);
      else await enter();
      return;
    }
    scene.current?.reject();
    setError(r.message);
    setBusy(false);
  }

  async function fingerprint() {
    if (busy) return;
    setBusy('passkey');
    setError(null);
    const r = await loginWithPasskey();
    if (r.ok) return enter();
    if (r.message) {
      scene.current?.reject();
      setError(r.message);
    }
    setHasPasskey(passkeySupported() && !!localPasskeyId());
    setBusy(false);
  }

  /** Enrolment is a bonus: whatever happens, the owner is already signed in and goes in. */
  async function activate() {
    if (busy === 'passkey') return;
    setBusy('passkey');
    await registerPasskey();
    await enter();
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-bg">
      <Suspense fallback={null}>
        <PulseScene bpm={bpm} onReady={(c) => (scene.current = c)} />
      </Suspense>
      <div
        className={`relative z-10 flex min-h-dvh flex-col items-center justify-end px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] transition-[opacity,transform] duration-700 sm:justify-center sm:pb-0 ${leaving ? 'pointer-events-none translate-y-4 opacity-0' : ''}`}
      >
        <div className="mb-auto pt-[18vh] text-center sm:mb-10 sm:pt-0">
          <h1 className="text-zones text-[64px] leading-none font-extrabold tracking-[-0.04em] sm:text-[88px]">Sports</h1>
          <p className="mt-3 text-sm text-ink-2">Cada batimento conta.</p>
        </div>
        {offer ? (
          <div className={CARD}>
            <Fingerprint size={28} className="text-accent" aria-hidden />
            <h2 className="mt-3 text-lg font-bold text-ink">Entrar com a digital da próxima vez</h2>
            <p className="mt-1 text-sm text-ink-2">
              Na próxima vez, o Sports abre com a biometria deste aparelho. A senha continua valendo.
            </p>
            <button type="button" onClick={activate} disabled={busy === 'passkey' || leaving} className={PRIMARY}>
              {busy === 'passkey' && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
              Ativar
            </button>
            <button
              type="button"
              onClick={() => {
                declineOffer();
                void enter();
              }}
              disabled={busy === 'passkey' || leaving}
              className="mt-2 min-h-12 w-full rounded-[var(--radius-control)] text-base font-semibold text-ink-2 hover:text-ink"
            >
              Agora não
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className={CARD} noValidate>
            {hasPasskey && (
              <>
                <button type="button" onClick={fingerprint} disabled={!!busy} className={`${PRIMARY} mt-0`}>
                  {busy === 'passkey' ? (
                    <LoaderCircle size={18} className="animate-spin" aria-hidden />
                  ) : (
                    <Fingerprint size={18} aria-hidden />
                  )}
                  Entrar com a digital
                </button>
                <p className="my-4 text-center text-xs text-ink-2">ou use a senha</p>
              </>
            )}
            {/* Hidden username so password managers can save and fill this login. */}
            <input type="text" name="username" autoComplete="username" value="sports" readOnly hidden />
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-ink">
              Senha
            </label>
            <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-bg/70 pr-1 focus-within:border-focus">
              <input
                id="password"
                name="password"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus={!hasPasskey}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  scene.current?.keystroke();
                }}
                className="min-h-12 w-full bg-transparent px-4 text-base text-ink outline-none focus-visible:outline-none"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? 'Esconder senha' : 'Mostrar senha'}
                className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-chip)] text-ink-2 hover:text-ink"
              >
                {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-bad-ink">
                {error}
              </p>
            )}
            <button type="submit" disabled={!!busy} className={PRIMARY}>
              {busy === 'password' && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
              Entrar
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
