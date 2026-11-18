import { useId, type CSSProperties } from 'react';
import { CountUp } from '../../lib/motion';

/** Preparation cycle the ring measures: 16 weeks before the race. */
export const RACE_CYCLE_DAYS = 112;

export function ringFraction(daysLeft: number): number {
  return Math.min(1, Math.max(0, 1 - daysLeft / RACE_CYCLE_DAYS));
}

const R = 74;
const CIRC = 2 * Math.PI * R;

export function RaceRing({ daysLeft, animate }: { daysLeft: number; animate: boolean }) {
  const id = useId();
  const today = daysLeft === 0;
  return (
    <div role="img" aria-label={today ? 'A prova é hoje' : `Faltam ${daysLeft} dias para a prova`} className="relative size-[170px] shrink-0">
      <svg width="170" height="170" viewBox="0 0 170 170" className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4c8df6" />
            <stop offset="0.4" stopColor="#2ead6b" />
            <stop offset="0.7" stopColor="#e6a23c" />
            <stop offset="1" stopColor="#e0457b" />
          </linearGradient>
        </defs>
        <circle cx="85" cy="85" r={R} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="12" />
        <circle
          cx="85"
          cy="85"
          r={R}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - ringFraction(daysLeft))}
          className={animate ? 'anim-ring' : undefined}
          style={{ '--circ': CIRC, filter: 'drop-shadow(0 0 8px rgb(224 69 123 / 0.35))' } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center" aria-hidden>
        <span className="numeral text-[52px] leading-[0.9]">{today ? 'Hoje' : <CountUp value={daysLeft} animate={animate} />}</span>
        <span className="mt-1 text-xs text-ink-2">{today ? 'é o dia da prova' : 'dias para a prova'}</span>
      </div>
    </div>
  );
}
