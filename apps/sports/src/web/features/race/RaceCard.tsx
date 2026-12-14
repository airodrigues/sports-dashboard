import { useLayout } from '../../lib/layout';
import { HeroBand, Tile } from '@hub/ui';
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

const LABEL = 'text-xs font-semibold';
const FIGURE = 'numeral text-[22px] leading-tight lg:text-[28px]';

/**
 * The Painel's hero: ring, race and figures on the zone gradient, in the hero ink only
 * (no text color class inside the band). The estimate chart stays below, on the neutral tile.
 */
export function RaceCard({ race }: { race: RaceCardDTO }) {
  const separated = useLayout() !== 'zonas';
  const animate = useFirstLoad('dashboard');
  const trend = race.estimateS !== null && race.estimate4wAgoS !== null ? race.estimate4wAgoS - race.estimateS : null;
  const gap = race.estimateS !== null ? race.estimateS - race.targetS : null;
  const trendText =
    trend !== null && trend !== 0 ? ` ${trend > 0 ? 'Melhorou' : 'Piorou'} ${formatDuration(Math.abs(trend))} em 4 semanas.` : '';
  const band = (
    <HeroBand className="flex flex-col items-center gap-6 sm:flex-row">
      {separated && <div className="land" aria-hidden />}
      <RaceRing daysLeft={race.daysLeft} animate={animate} onZones />
      <div className="flex w-full min-w-0 flex-col gap-4">
        <div>
          {separated && <small className="eyebrow">Próxima prova</small>}
          <h2 className="flex items-start gap-2 text-[22px] leading-tight font-extrabold tracking-[-0.02em] break-words lg:text-[28px]">
            <Flag size={18} className="mt-1 shrink-0" aria-hidden />
            <span className="min-w-0">{race.name}</span>
          </h2>
          <p className="mt-1 text-sm font-semibold">{dateFmt.format(new Date(`${race.date}T00:00:00Z`))}</p>
        </div>
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <dt className={LABEL}>Alvo</dt>
            <dd className={FIGURE}>{timeAndPace(race.targetS, race.distanceM)}</dd>
          </div>
          <div>
            <dt className={LABEL}>Estimativa atual</dt>
            <dd className={FIGURE}>{race.estimateS === null ? '—' : timeAndPace(race.estimateS, race.distanceM)}</dd>
          </div>
          <div>
            <dt className={LABEL}>Maior longão em 4 semanas</dt>
            <dd className="numeral text-xl">{formatKm(race.longestRunM)}</dd>
          </div>
          <div>
            <dt className={LABEL}>No pace-alvo esta semana</dt>
            <dd className="numeral text-xl">{formatKm(race.kmAtTargetPaceThisWeek * 1000)}</dd>
          </div>
        </dl>
        <p className="text-sm font-medium">
          {gap === null ? (
            'Faça um treino forte de 5 km ou mais para gerar a estimativa.'
          ) : gap <= 0 ? (
            <>
              <span className="mr-1 inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-on-zones/10 px-2.5 py-1 font-semibold">
                <TrendingUp size={14} aria-hidden />
                No ritmo do alvo, com {formatDuration(-gap)} de folga.
              </span>
              {trendText}
            </>
          ) : (
            `${formatDuration(gap)} acima do alvo.${trendText}`
          )}
        </p>
      </div>
    </HeroBand>
  );
  const chart = (
    <>
      <RaceChart race={race} />
      <p className="text-xs text-ink-3">
        Estimativa calculada pelos seus melhores trechos das últimas 6 semanas (fórmula de Riegel). Ela melhora quando você faz treinos
        fortes; corridas leves não mostram seu potencial.
      </p>
    </>
  );
  return separated ? (
    <>
      <Tile className="event sm:col-span-2 lg:col-span-7">{band}</Tile>
      <Tile className="forecast sm:col-span-2 lg:col-span-7" title="Evolução da estimativa">
        {chart}
      </Tile>
    </>
  ) : (
    <Tile className="sm:col-span-2 lg:col-span-7">
      {band}
      {chart}
    </Tile>
  );
}
