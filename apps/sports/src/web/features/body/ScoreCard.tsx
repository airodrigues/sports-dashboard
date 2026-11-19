import { Tile } from '@hub/ui';
import { useId, type CSSProperties } from 'react';
import type { BodyDTO } from '../../../shared/api-types';
import { baseline } from '../../../shared/metrics/body-analysis';
import { CountUp } from '../../lib/motion';
import { formatNumber } from '../../lib/ui-format';
import { Delta } from './shared';

const R = 52;
const C = 2 * Math.PI * R;

/** Body score ring (only measurements that have a score), with body age, visceral fat and BMR. */
export function ScoreCard({ rows, animate }: { rows: BodyDTO[]; animate: boolean }) {
  const gid = `score-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scored = rows.filter((r) => r.bodyScore !== null);
  const last = scored.at(-1);
  if (!last) return null;
  const score = last.bodyScore!;
  const year = baseline(scored, 365);
  const since = scored[0]!.measuredAt.slice(0, 7).split('-').reverse().join('/');
  return (
    <Tile className="sm:col-span-2 lg:col-span-4" title="Pontuação corporal" aside={`desde ${since}`}>
      <div className="flex items-center gap-5">
        <div role="img" aria-label={`Pontuação corporal ${formatNumber(score, 0)} de 100`} className="relative size-[130px] shrink-0">
          <svg width="130" height="130" viewBox="0 0 130 130" className="-rotate-90" aria-hidden>
            <defs>
              <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4c8df6" />
                <stop offset="0.4" stopColor="#2ead6b" />
                <stop offset="0.7" stopColor="#e6a23c" />
                <stop offset="1" stopColor="#e0457b" />
              </linearGradient>
            </defs>
            <circle cx="65" cy="65" r={R} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="11" />
            <circle
              cx="65"
              cy="65"
              r={R}
              fill="none"
              stroke={`url(#${gid})`}
              strokeWidth="11"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - Math.min(100, Math.max(0, score)) / 100)}
              className={animate ? 'anim-ring' : undefined}
              style={{ '--circ': C } as CSSProperties}
            />
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center" aria-hidden>
            <span className="numeral text-[44px] leading-none">
              <CountUp value={Math.round(score)} animate={animate} />
            </span>
            <span className="text-xs text-ink-2">de 100</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 text-sm text-ink-2">
          <span>
            1 ano: <Delta k="bodyScore" from={year} to={last} digits={0} />
          </span>
          <span>Idade corporal {formatNumber(last.bodyAge, 0)}</span>
          <span>Gordura visceral {formatNumber(last.visceralFat, 0)}</span>
          <span>TMB {formatNumber(last.bmrKcal, 0)} kcal</span>
        </div>
      </div>
    </Tile>
  );
}
