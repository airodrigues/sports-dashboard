import { Tile } from '@hub/ui';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { OverviewDTO } from '../../../shared/api-types';
import { useFirstLoad } from '../../lib/motion';
import { formatNumber, LOAD_LABEL } from '../../lib/ui-format';
import { VolumeChart } from '../analysis/VolumeChart';
import { axisProps, ChartTooltip, shortDate } from '../charts';

const LOAD_STYLE: Record<string, { color: string; Icon: typeof Minus }> = {
  recovery: { color: 'text-calm-ink', Icon: ArrowDownRight },
  maintenance: { color: 'text-ink-2', Icon: Minus },
  productive: { color: 'text-good-ink', Icon: ArrowUpRight },
  overload: { color: 'text-bad-ink', Icon: ArrowUpRight },
  insufficient: { color: 'text-ink-3', Icon: Minus },
};

/** Area charts draw nothing for a single point; show a dot in that case so the week is visible. */
export function efDot(points: number) {
  return points === 1 ? { r: 4, fill: 'var(--color-z3)', stroke: 'var(--color-surface)', strokeWidth: 2 } : (false as const);
}

export function TrainingEvolution({ training }: { training: OverviewDTO['training'] }) {
  const { load, efficiency } = training;
  const style = LOAD_STYLE[load.label]!;
  const animate = useFirstLoad('dashboard');
  const efData = efficiency.filter((e) => e.ef !== null);
  const efFirst = efData[0]?.ef ?? null;
  const efLast = efData.at(-1)?.ef ?? null;
  const efChange = efFirst && efLast ? ((efLast - efFirst) / efFirst) * 100 : null;
  return (
    <Tile
      className="sm:col-span-2 lg:col-span-7"
      title="Evolução nos treinos"
      aside={
        <span className={`inline-flex items-center gap-1 ${style.color}`}>
          <style.Icon size={15} aria-hidden />
          {LOAD_LABEL[load.label]}
        </span>
      }
    >
      <VolumeChart data={training.weeklyVolume} />
      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <h3 className="text-sm text-ink-2">Eficiência aeróbica</h3>
          <p className="numeral text-3xl">{efLast === null ? '—' : formatNumber(efLast, 2)}</p>
          <p className="text-sm text-ink-2">
            {efChange === null
              ? 'Aparece depois das primeiras corridas com frequência cardíaca.'
              : `${efChange >= 0 ? 'Subiu' : 'Caiu'} ${formatNumber(Math.abs(efChange), 1)}% em 12 semanas. Subir significa correr mais rápido com o mesmo batimento.`}
          </p>
        </div>
        <figure className="h-28 min-w-0" aria-label="Eficiência aeróbica por semana">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={efficiency} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="ef-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--color-z3)" stopOpacity={0.35} />
                  <stop offset="1" stopColor="var(--color-z3)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="weekStart" tickFormatter={shortDate} {...axisProps} interval="preserveStartEnd" minTickGap={24} />
              <YAxis domain={['auto', 'auto']} width={36} {...axisProps} tickFormatter={(v: number) => formatNumber(v, 2)} />
              <Tooltip content={<ChartTooltip format={(v) => formatNumber(v, 2)} labelFormat={(w) => `Semana de ${shortDate(String(w))}`} />} />
              <Area type="monotone" dataKey="ef" name="Eficiência (m/min por bpm)" stroke="var(--color-z3)" strokeWidth={2.5} fill="url(#ef-fill)" dot={efDot(efData.length)} activeDot={{ r: 4, fill: 'var(--color-z3)', stroke: 'var(--color-surface)', strokeWidth: 2 }} connectNulls isAnimationActive={animate} animationBegin={400} animationDuration={1200} />
            </AreaChart>
          </ResponsiveContainer>
        </figure>
      </div>
    </Tile>
  );
}
