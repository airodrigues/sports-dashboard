import { Tile } from '@hub/ui';
import { useLayout } from '../../lib/layout';
import { Flag } from 'lucide-react';

/** Race slot when no race is active: an invitation instead of an empty gap. */
export function RaceInvite() {
  const layout = useLayout();
  return (
    <Tile className="invite sm:col-span-2 lg:col-span-7" title={<span className="inline-flex items-center gap-2"><Flag size={16} className="text-accent" aria-hidden />Próxima prova</span>}>
      {layout === 'gazeta' && <div className="land" aria-hidden />}
      <div className="flex flex-1 flex-col items-start justify-center gap-4 py-4">
        <p className="max-w-sm text-sm text-ink-2">Cadastre sua próxima prova para acompanhar a preparação aqui.</p>
        <a href="/provas" className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">
          Cadastrar prova
        </a>
      </div>
    </Tile>
  );
}
