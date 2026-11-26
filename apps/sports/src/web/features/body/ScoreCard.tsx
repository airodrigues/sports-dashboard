import { Tile } from '@hub/ui';
import type { CSSProperties } from 'react';
import type { BodyDTO } from '../../../shared/api-types';
import { baseline } from '../../../shared/metrics/body-analysis';
import { CountUp } from '../../lib/motion';
import { formatNumber } from '../../lib/ui-format';
import { Delta } from './shared';

const R = 68;
const C = 2 * Math.PI * R;

/**
 * Body score ring (only measurements that have a score), with body age, visceral fat and BMR.
 * The hero of Composição: everything inside is drawn in the hero ink, with no text color class.
 */
export function ScoreCard({ rows, animate }: { rows: BodyDTO[]; animate: boolean }) {
  const scored = rows.filter((r) => r.bodyScore !== null);
  const last = scored.at(-1);
  if (!last) return null;
  const score = last.bodyScore!;
  const year = baseline(scored, 365);
  const since = scored[0]!.measuredAt.slice(0, 7).split('-').reverse().join('/');
  return (
    <Tile hero className="sm:col-span-2 lg:col-span-4" title="Pontuação corporal" aside={`desde ${since}`}>
      <div className="flex flex-wrap items-center gap-5">
        <div role="img" aria-label={`Pontuação corporal ${formatNumber(score, 0)} de 100`} className="relative size-[160px] shrink-0">
          <svg width="160" height="160" viewBox="0 0 160 160" className="-rotate-90" aria-hidden>
            <circle cx="80" cy="80" r={R} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="12" />
            <circle
              cx="80"
              cy="80"
              r={R}
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - Math.min(100, Math.max(0, score)) / 100)}
              className={animate ? 'anim-ring' : undefined}
              style={{ '--circ': C } as CSSProperties}
            />
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center" aria-hidden>
            <span className="numeral num-hero">
              <CountUp value={Math.round(score)} animate={animate} />
            </span>
            <span className="mt-1 text-xs font-semibold">de 100</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          <span>
            1 ano: <Delta k="bodyScore" from={year} to={last} digits={0} plain />
          </span>
          <span>Idade corporal {formatNumber(last.bodyAge, 0)}</span>
          <span>Gordura visceral {formatNumber(last.visceralFat, 0)}</span>
          <span>TMB {formatNumber(last.bmrKcal, 0)} kcal</span>
        </div>
      </div>
    </Tile>
  );
}
