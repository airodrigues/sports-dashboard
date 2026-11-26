import { KeyRound } from 'lucide-react';
import { keyExpiryWarning } from '../../lib/ui-format';

export function KeyBanner({ authError, keyExpiresOn, today }: { authError: boolean; keyExpiresOn: string | null; today: string }) {
  const message = authError
    ? 'A Garmin recusou a chave da API. A sincronização está pausada até você configurar uma chave nova.'
    : keyExpiryWarning(keyExpiresOn, today);
  if (!message) return null;
  return (
    <div role="alert" className="flex items-center gap-3 rounded-[var(--radius-control)] border border-warn/40 bg-warn-tint px-4 py-3 text-sm text-ink">
      <KeyRound size={16} className="shrink-0 text-warn-ink" aria-hidden />
      <span>
        {message} <a href="/config" className="underline underline-offset-2">Ver configurações</a>
      </span>
    </div>
  );
}
