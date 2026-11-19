import { Link } from '@tanstack/react-router';
import { Flag, HeartPulse, LayoutGrid, Scale, Settings, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SyncStatusDTO } from '../../shared/api-types';
import { useOverview } from '../api';
import { ThemeToggle } from '../features/settings/ThemeChoice';

const NAV = [
  { to: '/', label: 'Painel', Icon: LayoutGrid },
  { to: '/composicao', label: 'Composição', Icon: Scale },
  { to: '/provas', label: 'Provas', Icon: Flag },
  { to: '/financeiro', label: 'Financeiro', Icon: Wallet },
  { to: '/config', label: 'Configurações', Icon: Settings },
] as const;

const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Latest sync time (HH:MM, São Paulo) and average history progress while any backfill is pending. */
export function syncSummary(sync: SyncStatusDTO | undefined): { last: string | null; progress: number | null } {
  if (!sync) return { last: null, progress: null };
  const lastIso = sync.streams
    .map((s) => s.lastRecentAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);
  const pending = sync.streams.some((s) => !s.backfillDone);
  const progress = pending && sync.streams.length ? Math.round(sync.streams.reduce((s, x) => s + x.progressPct, 0) / sync.streams.length) : null;
  return { last: lastIso ? time.format(new Date(lastIso)) : null, progress };
}

export function SyncPill({ sync }: { sync: SyncStatusDTO | undefined }) {
  const { last, progress } = syncSummary(sync);
  const state = sync === undefined ? 'unknown' : sync.authError ? 'refused' : 'ok';
  const DOT = { unknown: 'bg-ink-3', refused: 'bg-bad', ok: 'anim-ping bg-good' } as const;
  const TEXT = { unknown: 'Verificando a Garmin…', refused: 'Chave da Garmin recusada', ok: 'Garmin conectado' } as const;
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-surface p-3 text-xs text-ink-2" role="status">
      <p className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-ink">
        <span className={`size-2 rounded-full ${DOT[state]}`} aria-hidden />
        {TEXT[state]}
      </p>
      <p>{last ? `Sincronizado às ${last}` : 'Aguardando a primeira sincronização'}</p>
      {progress !== null && <p>Histórico {progress}%</p>}
    </div>
  );
}

const linkProps = { activeOptions: { exact: true, includeSearch: false } } as const;

export function AppShell({ children }: { children: ReactNode }) {
  const sync = useOverview().data?.sync;
  return (
    <div className="mx-auto min-h-dvh max-w-[1480px] lg:grid lg:grid-cols-[228px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 border-r border-line bg-bg/60 px-4 py-6 backdrop-blur lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-extrabold">
          <span className="grid size-[34px] place-items-center rounded-[10px]" style={{ background: 'var(--gradient-brand)' }} aria-hidden>
            <HeartPulse size={18} color="#fff" />
          </span>
          Sports
          <ThemeToggle className="ml-auto" />
        </div>
        <nav aria-label="Seções" className="flex flex-col gap-1">
          {NAV.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              {...linkProps}
              className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm text-ink-2 hover:text-ink [&.active]:bg-accent/15 [&.active]:font-semibold [&.active]:text-ink [&.active]:shadow-[inset_3px_0_0_var(--color-accent)]"
            >
              <Icon size={17} aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto">
          <SyncPill sync={sync} />
        </div>
      </aside>

      <main className="flex min-w-0 flex-col gap-5 px-4 pt-5 pb-28 md:px-8 lg:pt-7 lg:pb-10">{children}</main>

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {NAV.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            {...linkProps}
            className="flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] text-ink-3 [&.active]:text-ink [&.active_svg]:text-accent"
          >
            <Icon size={20} aria-hidden />
            {label}
          </Link>
        ))}
        <ThemeToggle variant="bar" />
      </nav>
    </div>
  );
}
