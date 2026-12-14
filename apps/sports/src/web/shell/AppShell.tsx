import { Link, useRouterState } from '@tanstack/react-router';
import { Flag, HeartPulse, LayoutGrid, Scale, Settings, Wallet } from 'lucide-react';
import { LayoutContext, layoutFor, useLayouts } from '../lib/layout';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { SyncStatusDTO } from '../../shared/api-types';
import { useOverview } from '../api';
import { ThemeToggle } from '../features/settings/ThemeChoice';

const NAV = [
  { to: '/', label: 'Painel', Icon: LayoutGrid },
  { to: '/composicao', label: 'Composição', Icon: Scale },
  { to: '/provas', label: 'Provas', Icon: Flag },
  { to: '/financeiro', label: 'Financeiro', Icon: Wallet },
  { to: '/config', label: 'Configurações', short: 'Ajustes', Icon: Settings },
] as const satisfies readonly { to: string; label: string; short?: string; Icon: typeof Settings }[];

const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export const STREAM_LABEL: Record<string, string> = {
  activities: 'Atividades',
  daily: 'Resumos diários',
  sleep: 'Sono',
  hrv: 'HRV',
  body_battery: 'Body Battery',
  vo2max: 'VO2 máx.',
};

/** YYYY-MM-DD → DD/MM/AA. */
export const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

/** The stream whose history is being filled, how far back it reached, and its place in the order. */
export type HistoryStage = { text: string; step: number; total: number };

/**
 * Latest sync time (HH:MM, São Paulo) and, while any history is pending, the stage being filled.
 * A percentage either sat still (no known total of activities) or rounded to 0, so the stage names a date instead.
 */
export function syncSummary(sync: SyncStatusDTO | undefined): { last: string | null; history: HistoryStage | null } {
  if (!sync) return { last: null, history: null };
  const lastIso = sync.streams
    .map((s) => s.lastRecentAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);
  const i = sync.streams.findIndex((s) => !s.backfillDone);
  let history: HistoryStage | null = null;
  if (i >= 0) {
    const s = sync.streams[i]!;
    const label = STREAM_LABEL[s.stream] ?? s.stream;
    history = { text: s.reachedOn ? `${label} desde ${shortDate(s.reachedOn)}` : `${label}, começando`, step: i + 1, total: sync.streams.length };
  }
  return { last: lastIso ? time.format(new Date(lastIso)) : null, history };
}

export function SyncPill({ sync }: { sync: SyncStatusDTO | undefined }) {
  const { last, history } = syncSummary(sync);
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
      {history && (
        <>
          <p>Histórico: {history.text}</p>
          <p>
            etapa {history.step} de {history.total}
          </p>
        </>
      )}
    </div>
  );
}

const linkProps = { activeOptions: { exact: true, includeSearch: false } } as const;

export function AppShell({ children }: { children: ReactNode }) {
  const sync = useOverview().data?.sync;
  const main = useRef<HTMLElement>(null);
  const path = useRouterState({ select: state => state.location.pathname });
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = 0; }, [path]);
  const layout = layoutFor(useLayouts(), path);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.layout = layout;
    return () => { delete root.dataset.layout; };
  }, [layout]);
  return (
    <LayoutContext.Provider value={layout}>
    <div className="mx-auto min-h-dvh max-w-[1480px] lg:grid lg:grid-cols-[228px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-7 border-r border-line bg-bg/60 px-4 py-6 backdrop-blur lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-extrabold">
          <span
            data-brand-mark
            className="grid size-[34px] place-items-center rounded-[var(--radius-chip)] text-on-zones"
            style={{ background: 'linear-gradient(135deg, var(--zone-stops))' }}
            aria-hidden
          >
            <HeartPulse size={18} />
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
              className="flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] px-3 text-sm text-ink-2 [&:not(.active)]:hover:text-ink [&.active]:bg-ink [&.active]:font-semibold [&.active]:text-on-ink"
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

      <main ref={main} className="flex min-w-0 flex-col gap-5 px-4 pt-5 pb-28 md:px-8 lg:pt-7 lg:pb-10">{children}</main>

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            {...linkProps}
            className="flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] text-ink-3 [&.active]:text-ink [&.active_svg]:text-accent"
          >
            <item.Icon size={20} aria-hidden />
            {/* Six items share a phone's width: the longest label gets a short form here only. */}
            {'short' in item ? item.short : item.label}
          </Link>
        ))}
        <ThemeToggle variant="bar" />
      </nav>
    </div>
    </LayoutContext.Provider>
  );
}
