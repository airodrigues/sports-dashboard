import { Tile } from '@hub/ui';
import { Flag, TrendingUp } from 'lucide-react';
import type { RaceCardDTO } from '../../../shared/api-types';
import { formatDuration, formatKm, formatPace, paceFromTarget } from '../../lib/ui-format';
import { useFirstLoad } from '../../lib/motion';
import { RaceChart } from './RaceChart';
import { RaceRing } from './RaceRing';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function timeAndPace(s: number, distanceM: number) {
  return `${formatDuration(s)} · ${formatPace(paceFromTarget(s, distanceM))}/km`;
}

export function RaceCard({ race }: { race: RaceCardDTO }) {
  const animate = useFirstLoad('dashboard');
  const trend = race.estimateS !== null && race.estimate4wAgoS !== null ? race.estimate4wAgoS - race.estimateS : null;
  const gap = race.estimateS !== null ? race.estimateS - race.targetS : null;
  const trendText = trend !== null && trend !== 0 ? ` ${trend > 0 ? 'Melhorou' : 'Piorou'} ${formatDuration(Math.abs(trend))} em 4 semanas.` : '';
  return (
    <Tile
      className="sm:col-span-2 lg:col-span-7"
      title={
        <span className="inline-flex items-center gap-2">
          <Flag size={16} className="text-accent" aria-hidden />
          {race.name}
        </span>
      }
      aside={dateFmt.format(new Date(`${race.date}T00:00:00Z`))}
    >
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
        <RaceRing daysLeft={race.daysLeft} animate={animate} />
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-4">
          <div>
            <dt className="text-xs text-ink-2">Alvo</dt>
            <dd className="numeral text-[26px] leading-tight">{timeAndPace(race.targetS, race.distanceM)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">Estimativa atual</dt>
            <dd className="numeral text-zones text-[26px] leading-tight">{race.estimateS === null ? '—' : timeAndPace(race.estimateS, race.distanceM)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">Maior longão em 4 semanas</dt>
            <dd className="numeral text-xl">{formatKm(race.longestRunM)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-2">No pace-alvo esta semana</dt>
            <dd className="numeral text-xl">{formatKm(race.kmAtTargetPaceThisWeek * 1000)}</dd>
          </div>
          <dd className="col-span-2 text-sm text-ink-2">
            {gap === null ? (
              'Faça um treino forte de 5 km ou mais para gerar a estimativa.'
            ) : gap <= 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 px-3 py-1 font-semibold text-[#5fd393]">
                <TrendingUp size={14} aria-hidden />
                No ritmo do alvo, com {formatDuration(-gap)} de folga.{trendText}
              </span>
            ) : (
              `${formatDuration(gap)} acima do alvo.${trendText}`
            )}
          </dd>
        </dl>
      </div>
      <RaceChart race={race} />
      <p className="text-xs text-ink-3">
        Estimativa calculada pelos seus melhores trechos das últimas 6 semanas (fórmula de Riegel). Ela melhora quando você faz treinos fortes; corridas leves não mostram seu potencial.
      </p>
    </Tile>
  );
}
