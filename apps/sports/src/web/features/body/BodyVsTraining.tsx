import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { bodyVsTraining, segmentsByGap } from '../../../shared/metrics/body-analysis';

const W = 900;
const LEFT = 40;
const DAY = 864e5;
const ts = (s: string) => Date.parse(`${s.slice(0, 16)}:00Z`);

/**
 * Fat % (from the scale) above weekly running km (from Garmin), sharing one time axis over the last 12 months.
 * Two charts instead of a dual axis; the sentence only appears when the data shows a clear pattern.
 */
export function BodyVsTraining({ rows, weeks, now = new Date() }: { rows: BodyDTO[]; weeks: { weekStart: string; running: number }[]; now?: Date }) {
  const t1 = now.getTime();
  const t0 = t1 - 365 * DAY;
  const fat = rows.filter((r) => r.fatPct !== null && ts(r.measuredAt) >= t0);
  const km = weeks.filter((w) => ts(`${w.weekStart}T00:00`) >= t0);
  if (fat.length < 2 && km.length === 0) return null;
  const { sentence } = bodyVsTraining(rows, weeks, now);
  const x = (ms: number) => LEFT + ((ms - t0) / (t1 - t0)) * (W - LEFT - 10);

  const fv = fat.map((r) => r.fatPct!);
  const fmin = Math.floor(Math.min(...fv, 100)) - 1;
  const fmax = Math.ceil(Math.max(...fv, 0)) + 1;
  const H1 = 130;
  const yF = (v: number) => 10 + (1 - (v - fmin) / (fmax - fmin || 1)) * (H1 - 24);
  // Gaps over 60 days break the line: no invented data between distant weigh-ins.
  const fatSegs = segmentsByGap(fat.map((r) => ({ t: r.measuredAt, v: r.fatPct! })));

  const H2 = 120;
  const base = 100;
  const kmax = Math.max(50, Math.ceil(Math.max(0, ...km.map((w) => w.running)) / 50) * 50);
  const yK = (v: number) => base - (v / kmax) * (base - 6);
  const bw = Math.max(3, ((W - LEFT) / 53) * 0.62);
  const months = Array.from({ length: 6 }, (_, i) => new Date(t0 + ((i + 0.5) * (t1 - t0)) / 6));

  return (
    <Tile className="sm:col-span-2 lg:col-span-12" title="Corpo × treino" aside="últimos 12 meses · balança × corrida (Garmin)">
      <div>
        <div className="text-xs text-ink-3">Gordura corporal (%)</div>
        <svg viewBox={`0 0 ${W} ${H1}`} width="100%" className="overflow-visible" style={{ height: 'auto', aspectRatio: `${W} / ${H1}` }} role="img" aria-label="Gordura corporal nos últimos 12 meses">
          {Array.from({ length: Math.floor((fmax - fmin) / 2) + 1 }, (_, i) => fmin + i * 2).map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={yF(v)} y2={yF(v)} stroke="var(--color-line)" />
              <text x={LEFT - 8} y={yF(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">{`${v}%`}</text>
            </g>
          ))}
          {fatSegs.map((g) => (
            <path
              key={g[0]!.t}
              data-testid="bvt-fat-seg"
              className="anim-draw"
              pathLength={1}
              d={`M${g.map((p) => `${x(ts(p.t)).toFixed(1)},${yF(p.v).toFixed(1)}`).join(' L')}`}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          ))}
          {fat.map((r) => (
            <circle key={r.id} cx={x(ts(r.measuredAt))} cy={yF(r.fatPct!)} r="3.5" fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth="2" />
          ))}
        </svg>
      </div>
      <div>
        <div className="text-xs text-ink-3">Corrida por semana (km)</div>
        <svg viewBox={`0 0 ${W} ${H2}`} width="100%" className="overflow-visible" style={{ height: 'auto', aspectRatio: `${W} / ${H2}` }} role="img" aria-label="Quilômetros de corrida por semana nos últimos 12 meses">
          <defs>
            <linearGradient id="bvt-km" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="var(--color-z2)" />
              <stop offset="1" stopColor="var(--color-z5)" />
            </linearGradient>
          </defs>
          {[0, kmax / 2, kmax].map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={yK(v)} y2={yK(v)} stroke="var(--color-line)" />
              <text x={LEFT - 8} y={yK(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
                {v}
              </text>
            </g>
          ))}
          {km.map((w, i) => {
            const xx = x(ts(`${w.weekStart}T00:00`));
            return <rect key={w.weekStart} className="anim-grow-y" style={{ animationDelay: `${0.2 + i * 0.012}s` }} x={xx} y={yK(w.running)} width={bw} height={base - yK(w.running)} rx="2" fill="url(#bvt-km)" />;
          })}
          {months.map((d) => (
            <text key={d.toISOString()} x={x(d.getTime())} y={H2 - 2} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">
              {d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '')}
            </text>
          ))}
        </svg>
      </div>
      <p className="rounded-[14px] bg-raised px-4 py-3 text-sm text-ink-2">{sentence}</p>
    </Tile>
  );
}
