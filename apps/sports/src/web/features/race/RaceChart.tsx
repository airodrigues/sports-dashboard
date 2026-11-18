import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RaceCardDTO } from '../../../shared/api-types';
import { formatDuration } from '../../lib/ui-format';
import { axisProps, ChartTooltip, shortDate } from '../charts';

/** Weekly estimate converging toward the target (one axis: race time). */
export function RaceChart({ race }: { race: RaceCardDTO }) {
  const data = race.weekly.map((w) => ({ week: w.weekStart, estimate: w.estimateS }));
  const values = data.flatMap((d) => (d.estimate === null ? [] : [d.estimate])).concat(race.targetS);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const step = max - min > 1200 ? 600 : 300;
  const lo = Math.floor((min - 60) / step) * step;
  const hi = Math.ceil((max + 60) / step) * step;
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  return (
    <figure className="h-56 min-w-0" aria-label="Estimativa de tempo semana a semana comparada ao alvo">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="week" tickFormatter={shortDate} {...axisProps} interval="preserveStartEnd" />
          <YAxis domain={[lo, hi]} ticks={ticks} reversed tickFormatter={(v: number) => formatDuration(v)} width={58} {...axisProps} />
          <ReferenceLine y={race.targetS} stroke="var(--color-ink-2)" strokeDasharray="4 4" label={{ value: 'alvo', position: 'insideTopRight', fill: 'var(--color-ink-2)', fontSize: 12 }} />
          <Tooltip content={<ChartTooltip format={(v) => formatDuration(v)} labelFormat={(w) => `Semana de ${shortDate(String(w))}`} />} cursor={{ stroke: 'var(--color-line-strong)' }} />
          <Line type="monotone" dataKey="estimate" name="Estimativa" stroke="var(--color-run)" strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: 'var(--color-run)' }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
