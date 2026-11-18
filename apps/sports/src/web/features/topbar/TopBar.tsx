import { Segmented } from '@hub/ui';
import { RefreshCw } from 'lucide-react';
import type { OverviewDTO, Period, SportFilter } from '../../../shared/api-types';
import { useSyncNow, useWeather } from '../../api';
import { greeting } from '../../lib/ui-format';
import { BADGE, WeatherIcon } from '../weather/Weather';
import { syncSummary } from '../../shell/AppShell';
import { KeyBanner } from './KeyBanner';

const PERIODS: { value: Period; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '1y', label: '1A' },
];
const SPORTS: { value: SportFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'running', label: 'Corrida' },
  { value: 'strength', label: 'Força' },
  { value: 'cycling', label: 'Ciclismo' },
];

const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(new Date()));

function syncLine(sync: OverviewDTO['sync']): string {
  const { last, progress } = syncSummary(sync);
  return `${last ? `Sincronizado às ${last}` : 'Aguardando a primeira sincronização'}${progress !== null ? `, histórico ${progress}%` : ''}`;
}

function SyncButton() {
  const run = useSyncNow();
  return (
    <button
      onClick={() => run.mutate({})}
      disabled={run.isPending}
      aria-label="Sincronizar agora"
      className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm font-semibold text-ink hover:bg-raised disabled:opacity-60 md:px-3.5"
    >
      <RefreshCw size={15} className={run.isPending ? 'animate-spin' : ''} aria-hidden />
      <span className="hidden md:inline">Sincronizar</span>
    </button>
  );
}

interface TopBarProps {
  overview: OverviewDTO | undefined;
  period: Period;
  sport: SportFilter;
  onPeriod: (p: Period) => void;
  onSport: (s: SportFilter) => void;
}

export function TopBar({ overview, period, sport, onPeriod, onSport }: TopBarProps) {
  const w = useWeather().data;
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="order-0 mr-auto min-w-0">
          <h1 className="text-[40px] leading-none font-extrabold tracking-[-0.03em] lg:text-[44px]">{greeting(hourNow())}</h1>
          <p className="mt-2 text-sm text-ink-2">{longDate.format(new Date())}</p>
          {/* Below lg the sidebar (and its Garmin status) is hidden: repeat the status here. */}
          {overview && <p className="mt-0.5 text-xs text-ink-3 lg:hidden">{syncLine(overview.sync)}</p>}
        </div>
        <div className="order-1 self-start md:order-3 md:self-auto">
          <SyncButton />
        </div>
        {w && (
          <div className="order-2 flex basis-full items-center gap-3 md:basis-auto lg:hidden">
            <WeatherIcon code={w.current.code} size={22} />
            <div>
              <div className="numeral text-xl">
                {Math.round(w.current.tempC)} °C <span className="text-sm font-normal text-ink-2">sensação {Math.round(w.current.apparentC)} °C</span>
              </div>
              <span className={`inline-block rounded-full border px-2 py-0.5 text-xs ${BADGE[w.badge].cls}`}>{BADGE[w.badge].label}</span>
            </div>
          </div>
        )}
        <div className="order-3 -mx-4 flex w-[calc(100%+2rem)] items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:thin] md:order-2 md:mx-0 md:w-auto md:flex-wrap md:overflow-visible md:p-0 [&>*]:shrink-0">
          <Segmented label="Período" value={period} options={PERIODS} onChange={onPeriod} />
          <Segmented label="Esporte" value={sport} options={SPORTS} onChange={onSport} />
        </div>
      </div>
      {overview && <KeyBanner authError={overview.sync.authError} keyExpiresOn={overview.sync.keyExpiresOn} today={overview.today} />}
    </header>
  );
}
