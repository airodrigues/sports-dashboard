import { useId, type CSSProperties } from 'react';
import { CountUp } from '../../lib/motion';
import { ZoneStops } from '../charts';

/** Preparation cycle the ring measures: 16 weeks before the race. */
export const RACE_CYCLE_DAYS = 112;

export function ringFraction(daysLeft: number): number {
  return Math.min(1, Math.max(0, 1 - daysLeft / RACE_CYCLE_DAYS));
}

const R = 74;
const CIRC = 2 * Math.PI * R;

/**
 * Countdown ring. On a neutral surface the arc takes the zone gradient;
 * `onZones` is for a hero, where the gradient is already the background: track, arc and text take the hero ink.
 */
export function RaceRing({ daysLeft, animate, onZones = false }: { daysLeft: number; animate: boolean; onZones?: boolean }) {
  const id = useId();
  const today = daysLeft === 0;
  return (
    <div role="img" aria-label={today ? 'A prova é hoje' : `Faltam ${daysLeft} dias para a prova`} className="relative size-[170px] shrink-0">
      <svg width="170" height="170" viewBox="0 0 170 170" className="-rotate-90" aria-hidden>
        {!onZones && (
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <ZoneStops />
            </linearGradient>
          </defs>
        )}
        <circle cx="85" cy="85" r={R} fill="none" stroke={onZones ? 'currentColor' : 'var(--color-track)'} strokeOpacity={onZones ? 0.2 : undefined} strokeWidth="12" />
        <circle
          cx="85"
          cy="85"
          r={R}
          fill="none"
          stroke={onZones ? 'currentColor' : `url(#${id})`}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - ringFraction(daysLeft))}
          className={animate ? 'anim-ring' : undefined}
          style={{ '--circ': CIRC, ...(onZones ? {} : { filter: 'drop-shadow(0 0 8px rgb(224 69 123 / 0.35))' }) } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center" aria-hidden>
        <span className={onZones ? 'numeral num-hero' : 'numeral text-[52px] leading-[0.9]'}>{today ? 'Hoje' : <CountUp value={daysLeft} animate={animate} />}</span>
        <span className={onZones ? 'mt-1 text-xs font-semibold' : 'mt-1 text-xs text-ink-2'}>{today ? 'é o dia da prova' : 'dias para a prova'}</span>
      </div>
    </div>
  );
}
