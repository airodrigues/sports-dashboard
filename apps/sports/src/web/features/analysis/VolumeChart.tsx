import { Bar, BarChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { WeekVolume } from '../../../shared/api-types';
import { useFirstLoad } from '../../lib/motion';
import { formatHm, formatNumber } from '../../lib/ui-format';
import { axisProps, ChartTooltip, shortDate } from '../charts';

const SERIES = [
  { key: 'running', name: 'Corrida', color: 'var(--color-run)', fill: 'url(#vol-run)' },
  { key: 'cycling', name: 'Ciclismo', color: 'var(--color-ride)', fill: 'var(--color-ride)' },
  { key: 'other', name: 'Outros', color: 'var(--color-other)', fill: 'var(--color-other)' },
] as const;

/** Weekly km stacked by sport with the 4-week moving average; strength minutes are reported as text (different unit). */
export function VolumeChart({ data, height = 220 }: { data: WeekVolume[]; height?: number }) {
  const present = SERIES.filter((s) => data.some((d) => d[s.key] > 0));
  const shown = present.length ? present : [SERIES[0]];
  const strength = data.reduce((s, d) => s + d.strengthMin, 0);
  const animate = useFirstLoad('dashboard');
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Legenda">
        {shown.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.key === 'running' ? 'linear-gradient(var(--color-z5), var(--color-z2))' : s.color }} aria-hidden />
            {s.name}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full bg-ink" aria-hidden />
          Média de 4 semanas
        </li>
      </ul>
      <figure style={{ height }} aria-label="Quilômetros por semana">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%">
            <defs>
              <linearGradient id="vol-run" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="var(--color-z2)" />
                <stop offset="1" stopColor="var(--color-z5)" />
              </linearGradient>
            </defs>
            <XAxis dataKey="weekStart" tickFormatter={shortDate} {...axisProps} interval="preserveStartEnd" minTickGap={16} />
            <YAxis width={36} {...axisProps} tickFormatter={(v: number) => formatNumber(v, 0)} />
            <Tooltip
              cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
              content={<ChartTooltip format={(v) => `${formatNumber(v, 1)} km`} labelFormat={(w) => `Semana de ${shortDate(String(w))}`} />}
            />
            {shown.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="km"
                fill={s.fill}
                stroke="var(--color-surface)"
                strokeWidth={2}
                radius={i === shown.length - 1 ? [6, 6, 0, 0] : 0}
                isAnimationActive={animate}
                animationDuration={900}
              />
            ))}
            <Line dataKey="movingAvg4w" name="Média 4 sem." type="monotone" stroke="var(--color-ink)" strokeWidth={2.5} dot={false} isAnimationActive={animate} animationBegin={300} animationDuration={1200} />
          </BarChart>
        </ResponsiveContainer>
      </figure>
      {strength > 0 && (
        <p className="text-sm text-ink-2">
          Força no período: <span className="numeral text-ink">{formatHm(strength * 60)}</span>
        </p>
      )}
    </div>
  );
}
