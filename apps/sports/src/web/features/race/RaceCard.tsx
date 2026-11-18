import { Tile } from '@hub/ui';
import { Flag } from 'lucide-react';
import type { RaceCardDTO } from '../../../shared/api-types';
import { formatDuration, formatKm, formatPace, paceFromTarget } from '../../lib/ui-format';
import { RaceChart } from './RaceChart';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function timeAndPace(s: number, distanceM: number) {
  return `${formatDuration(s)} · ${formatPace(paceFromTarget(s, distanceM))}/km`;
}

export function RaceCard({ race }: { race: RaceCardDTO }) {
  const trend = race.estimateS !== null && race.estimate4wAgoS !== null ? race.estimate4wAgoS - race.estimateS : null;
  const gap = race.estimateS !== null ? race.estimateS - race.targetS : null;
  return (
    <Tile
      className="sm:col-span-2 lg:col-span-8"
      title={
        <span className="inline-flex items-center gap-2">
          <Flag size={16} className="text-ink-2" aria-hidden />
          {race.name} <span className="font-normal text-ink-2">{dateFmt.format(new Date(`${race.date}T00:00:00Z`))}</span>
        </span>
      }
      aside={race.daysLeft === 0 ? 'é hoje' : `faltam ${race.daysLeft} dias`}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 self-start">
          <div className="col-span-2">
            <dt className="text-sm text-ink-2">Alvo</dt>
            <dd className="numeral text-3xl">{timeAndPace(race.targetS, race.distanceM)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-sm text-ink-2">Estimativa atual</dt>
            <dd className="numeral text-3xl text-run">{race.estimateS === null ? '—' : timeAndPace(race.estimateS, race.distanceM)}</dd>
            <dd className="mt-1 text-sm text-ink-2">
              {gap === null
                ? 'Faça um treino forte de 5 km ou mais para gerar a estimativa.'
                : gap <= 0
                  ? `No ritmo do alvo, com ${formatDuration(-gap)} de folga.`
                  : `${formatDuration(gap)} acima do alvo.`}
              {trend !== null && trend !== 0 && ` ${trend > 0 ? 'Melhorou' : 'Piorou'} ${formatDuration(Math.abs(trend))} em 4 semanas.`}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">Maior longão em 4 semanas</dt>
            <dd className="numeral text-xl">{formatKm(race.longestRunM)}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">No pace-alvo esta semana</dt>
            <dd className="numeral text-xl">{formatKm(race.kmAtTargetPaceThisWeek * 1000)}</dd>
          </div>
        </dl>
        <RaceChart race={race} />
      </div>
      <p className="text-xs text-ink-3">
        Estimativa calculada pelos seus melhores trechos das últimas 6 semanas (fórmula de Riegel). Ela melhora quando você faz treinos fortes; corridas leves não mostram seu potencial.
      </p>
    </Tile>
  );
}
