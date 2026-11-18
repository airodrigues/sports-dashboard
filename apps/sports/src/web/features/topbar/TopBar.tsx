import { Segmented } from '@hub/ui';
import { RefreshCw } from 'lucide-react';
import type { OverviewDTO, Period, SportFilter } from '../../../shared/api-types';
import { useSyncNow, useWeather } from '../../api';
import { greeting } from '../../lib/ui-format';
import { BADGE, WeatherIcon } from '../weather/Weather';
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

const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(new Date()));

function SyncStatus({ sync }: { sync: OverviewDTO['sync'] | undefined }) {
  const run = useSyncNow();
  const last = sync?.streams
    .map((s) => s.lastRecentAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const pending = sync?.streams.filter((s) => !s.backfillDone) ?? [];
  const progress = sync ? Math.round(sync.streams.reduce((s, x) => s + x.progressPct, 0) / sync.streams.length) : null;
  return (
    <div className="flex items-center gap-2 text-sm text-ink-2">
      <span>
        {last ? `Sincronizado às ${time.format(new Date(last))}` : 'Aguardando a primeira sincronização'}
        {pending.length > 0 && progress !== null && `, histórico ${progress}%`}
      </span>
      <button
        onClick={() => run.mutate({})}
        disabled={run.isPending}
        aria-label="Sincronizar agora"
        className="grid size-11 place-items-center rounded-full hover:bg-raised disabled:opacity-50"
      >
        <RefreshCw size={16} className={run.isPending ? 'animate-spin' : ''} aria-hidden />
      </button>
    </div>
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight" style={{ fontVariationSettings: "'wdth' 85" }}>
            {greeting(hourNow())}
          </h1>
          <SyncStatus sync={overview?.sync} />
        </div>
        {w && (
          <div className="flex items-center gap-3 lg:hidden">
            <WeatherIcon code={w.current.code} size={22} />
            <div>
              <div className="numeral text-xl">
                {Math.round(w.current.tempC)} °C <span className="text-sm font-normal text-ink-2">sensação {Math.round(w.current.apparentC)} °C</span>
              </div>
              <span className={`inline-block rounded-full border px-2 py-0.5 text-xs ${BADGE[w.badge].cls}`}>{BADGE[w.badge].label}</span>
            </div>
          </div>
        )}
      </div>
      {overview && <KeyBanner authError={overview.sync.authError} keyExpiresOn={overview.sync.keyExpiresOn} today={overview.today} />}
      <div className="sticky top-0 z-30 -mx-4 flex flex-wrap gap-2 bg-bg/80 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0">
        <Segmented label="Período" value={period} options={PERIODS} onChange={onPeriod} />
        <Segmented label="Esporte" value={sport} options={SPORTS} onChange={onSport} />
      </div>
    </header>
  );
}
