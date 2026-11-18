import type { AnalysisDTO } from '../../../shared/api-types';

const ZONE_BG = ['bg-z1', 'bg-z2', 'bg-z3', 'bg-z4', 'bg-z5'];

const hm = (s: number) => `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`;

/** Time in Z1..Z5: horizontal bars, each directly labeled (zone color is never the only cue). */
export function ZonesBars({ zones }: { zones: AnalysisDTO['zones'] }) {
  const values = [zones.z1S, zones.z2S, zones.z3S, zones.z4S, zones.z5S];
  const total = values.reduce((s, v) => s + v, 0);
  const max = Math.max(...values, 1);
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Tempo por zona de frequência cardíaca">
      {values.map((v, i) => (
        <li key={i} data-zone={String(i + 1)} className="grid grid-cols-[2rem_1fr_6.5rem] items-center gap-3 text-sm">
          <span className="text-ink-2">Z{i + 1}</span>
          <span className="h-3 rounded-r-[4px] bg-raised">
            <span data-bar className={`block h-full rounded-r-[4px] ${ZONE_BG[i]}`} style={{ width: `${(v / max) * 100}%` }} />
          </span>
          <span className="numeral text-right">
            <span>{hm(v)}</span> <span className="text-ink-3">{total ? Math.round((v / total) * 100) : 0}%</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
