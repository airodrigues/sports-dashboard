import { Bike, Dumbbell, Footprints, Activity as ActivityIcon } from 'lucide-react';
import type { ActivityListItem, SportGroup } from '../../../shared/api-types';
import { formatDuration, formatKm, formatNumber, formatPace } from '../../lib/ui-format';

const ICONS: Record<SportGroup, typeof Bike> = { running: Footprints, cycling: Bike, strength: Dumbbell, other: ActivityIcon };
const dateFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export function sportIcon(group: SportGroup) {
  return ICONS[group];
}

export function speedOrPace(a: Pick<ActivityListItem, 'paceS' | 'speedKmh'>): string {
  if (a.paceS !== null) return `${formatPace(a.paceS)}/km`;
  if (a.speedKmh !== null) return `${formatNumber(a.speedKmh, 1)} km/h`;
  return '—';
}

const when = (local: string) => `${dateFmt.format(new Date(`${local.slice(0, 10)}T00:00:00Z`))}, ${local.slice(11, 16)}`;

/** Activity history: cards on phones, a dense grid on wider screens. Each row is one button. */
export function ActivityRows({ items, onOpen }: { items: ActivityListItem[]; onOpen: (id: number) => void }) {
  return (
    <ul className="flex flex-col">
      <li aria-hidden className="hidden grid-cols-[minmax(0,2.2fr)_repeat(6,minmax(0,1fr))] gap-3 px-3 pb-2 text-xs text-ink-3 md:grid">
        <span>Treino</span>
        <span className="text-right">Distância</span>
        <span className="text-right">Duração</span>
        <span className="text-right">Ritmo</span>
        <span className="text-right">FC média</span>
        <span className="text-right">Elevação</span>
        <span className="text-right">Clima</span>
      </li>
      {items.map((a) => {
        const Icon = ICONS[a.group];
        return (
          <li key={a.id} className="border-t border-line">
            <button
              onClick={() => onOpen(a.id)}
              aria-label={`${a.name ?? 'Atividade'}, ${when(a.startLocal)}`}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 rounded-xl px-3 py-3 text-left transition-colors hover:bg-raised md:grid-cols-[minmax(0,2.2fr)_repeat(6,minmax(0,1fr))] md:items-center"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent/15 text-accent" aria-hidden>
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.name ?? 'Atividade'}</span>
                  <span className="block text-xs text-ink-3">{when(a.startLocal)}</span>
                </span>
              </span>
              <span className="numeral text-right md:order-none">{a.distanceM > 0 ? formatKm(a.distanceM) : '—'}</span>
              <span className="numeral col-span-2 flex gap-4 text-sm text-ink-2 md:contents md:text-base md:text-ink">
                <span className="md:text-right">{formatDuration(a.durationS)}</span>
                <span className="md:text-right">{speedOrPace(a)}</span>
                <span className="md:text-right">{a.avgHr === null ? '—' : `${Math.round(a.avgHr)} bpm`}</span>
                <span className="hidden md:block md:text-right">{a.elevationGainM === null ? '—' : `${Math.round(a.elevationGainM)} m`}</span>
                <span className="ml-auto md:ml-0 md:text-right">{a.weather?.tempC == null ? '—' : `${Math.round(a.weather.tempC)} °C`}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
