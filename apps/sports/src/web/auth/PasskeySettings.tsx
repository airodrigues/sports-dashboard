import { Button } from '@hub/ui';
import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';
import { forgetLocalPasskey, localPasskeyId, passkeySupported, registerPasskey } from './passkey';

type Passkey = { id: string; name: string; createdAt: number; lastUsedAt: number | null };

const date = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Configurações → "Entrar com a digital": the enrolled devices, removal (which stops fingerprint
 * logins on that device but does not sign it out), and enrolment of this device.
 */
export function PasskeySettings() {
  const [items, setItems] = useState<Passkey[] | null>(null);
  const [local, setLocal] = useState(localPasskeyId);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supported = passkeySupported();

  const load = useCallback(async () => {
    try {
      setItems(await request<Passkey[]>('/api/auth/passkeys'));
    } catch {
      setError('Não foi possível carregar os aparelhos.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // A device whose passkey was removed elsewhere is offered enrolment again.
  const enrolled = !!local && !!items?.some((p) => p.id === local);
  const canEnrol = supported && items !== null && !enrolled;

  async function enrol() {
    setBusy(true);
    setError(null);
    const r = await registerPasskey();
    if (r.ok) {
      setLocal(localPasskeyId());
      await load();
    } else if (r.message) setError(r.message);
    setBusy(false);
  }

  async function remove(p: Passkey) {
    setBusy(true);
    setError(null);
    try {
      await request<void>(`/api/auth/passkeys/${encodeURIComponent(p.id)}`, { method: 'DELETE' });
      if (p.id === local) {
        forgetLocalPasskey();
        setLocal(null);
      }
      setItems((list) => list?.filter((x) => x.id !== p.id) ?? null);
    } catch {
      setError('Não foi possível remover agora. Tente de novo.');
    }
    setConfirming(null);
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-2">
        Entre com a biometria do aparelho em vez da senha. Remover um aparelho impede a digital nele, mas não encerra a sessão
        que já está aberta.
      </p>
      {items && !items.length && <p className="text-sm text-ink-2">Nenhum aparelho cadastrado.</p>}
      {!!items?.length && (
        <ul className="divide-y divide-line">
          {items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {p.name}
                  {p.id === local && <span className="ml-2 text-xs font-normal text-ink-2">este aparelho</span>}
                </p>
                <p className="text-xs text-ink-2">
                  Desde {date(p.createdAt)} · {p.lastUsedAt ? `último uso ${date(p.lastUsedAt)}` : 'ainda não usada'}
                </p>
              </div>
              {confirming === p.id ? (
                <div className="flex gap-2">
                  <Button variant="ghost" disabled={busy} onClick={() => setConfirming(null)}>
                    Cancelar
                  </Button>
                  <Button disabled={busy} onClick={() => void remove(p)}>
                    Confirmar remoção
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" disabled={busy} aria-label={`Remover ${p.name}`} onClick={() => setConfirming(p.id)}>
                  Remover
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!supported && <p className="text-sm text-ink-2">Este navegador não aceita entrar com a digital.</p>}
      {canEnrol && (
        <Button disabled={busy} onClick={() => void enrol()} className="self-start">
          Ativar neste aparelho
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad-ink">
          {error}
        </p>
      )}
    </div>
  );
}
