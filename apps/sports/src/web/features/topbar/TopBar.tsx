import { Badge, Button } from '@hub/ui';
import { RefreshCw } from 'lucide-react';
import type { OverviewDTO } from '../../../shared/api-types';
import { useSyncNow, useWeather } from '../../api';
import { greeting } from '../../lib/ui-format';
import { BADGE, WeatherIcon } from '../weather/Weather';
import { syncSummary } from '../../shell/AppShell';
import { KeyBanner } from './KeyBanner';

const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' });
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(new Date()));

function syncLine(sync: OverviewDTO['sync']): string {
  const { last, history } = syncSummary(sync);
  return `${last ? `Sincronizado às ${last}` : 'Aguardando a primeira sincronização'}${history ? ` · histórico: ${history.text} (etapa ${history.step} de ${history.total})` : ''}`;
}

function SyncButton() {
  const run = useSyncNow();
  return (
    <Button variant="primary" size="sm" onClick={() => run.mutate({})} disabled={run.isPending} aria-label="Sincronizar agora" className="shrink-0">
      <RefreshCw size={15} className={run.isPending ? 'animate-spin' : ''} aria-hidden />
      <span className="hidden md:inline">Sincronizar</span>
    </Button>
  );
}

interface TopBarProps {
  overview: OverviewDTO | undefined;
}

export function TopBar({ overview }: TopBarProps) {
  const w = useWeather().data;
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="order-0 mr-auto min-w-0">
          <h1 className="page-title">{greeting(hourNow())}</h1>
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
              <Badge tone={BADGE[w.badge].tone}>{BADGE[w.badge].label}</Badge>
            </div>
          </div>
        )}
      </div>
      {overview && <KeyBanner authError={overview.sync.authError} keyExpiresOn={overview.sync.keyExpiresOn} today={overview.today} />}
    </header>
  );
}
