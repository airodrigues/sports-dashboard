import { Button } from '@hub/ui';
import { useState } from 'react';
import { logout, notifyUnauthorized } from './session';

/** Signs out only when the server confirms; the gate then wipes this device's cached data. */
export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          if (await logout()) notifyUnauthorized();
          else setError('Sem conexão: não foi possível sair. Tente de novo quando estiver online.');
          setBusy(false);
        }}
      >
        Sair
      </Button>
      {error && (
        <p role="alert" className="text-sm text-[#fb7185]">
          {error}
        </p>
      )}
    </div>
  );
}
