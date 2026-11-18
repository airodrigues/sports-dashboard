import { Skeleton, Tile } from '@hub/ui';
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { Period, SportFilter } from '../../../shared/api-types';
import { useAnalysis } from '../../api';
import { formatPace } from '../../lib/ui-format';
import { axisProps, shortDate } from '../charts';
import { VolumeChart } from './VolumeChart';
import { ZonesBars } from './ZonesBars';

function PaceVsHr({ points }: { points: { date: string; paceS: number; avgHr: number }[] }) {
  if (points.length === 0) return <p className="text-sm text-ink-2">Sem corridas com frequência cardíaca no período.</p>;
  const data = points.map((p) => ({ ...p, t: Date.parse(p.date.slice(0, 10)) }));
  return (
    <figure className="h-64 min-w-0" aria-label="Pace médio por frequência cardíaca média em cada corrida">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis type="number" dataKey="avgHr" name="FC média" domain={['dataMin - 5', 'dataMax + 5']} tickFormatter={(v: number) => `${Math.round(v)} bpm`} allowDecimals={false} {...axisProps} />
          <YAxis type="number" dataKey="paceS" name="Pace" reversed domain={['dataMin - 15', 'dataMax + 15']} tickFormatter={(v: number) => formatPace(v)} width={44} {...axisProps} />
          <ZAxis range={[64, 64]} />
          <Tooltip
            cursor={false}
            content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload;
              if (!p) return null;
              return (
                <div className="rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm">
                  <div className="text-ink-2">{shortDate(p.date)}</div>
                  <div className="numeral">
                    {formatPace(p.paceS)}/km com {Math.round(p.avgHr)} bpm
                  </div>
                </div>
              );
            }}
          />
          <Scatter data={data} fill="var(--color-run)" stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
      <figcaption className="text-xs text-ink-3">Cada ponto é uma corrida. Mais para cima e para a esquerda é mais rápido com menos batimento.</figcaption>
    </figure>
  );
}

export function Analysis({ period, sport }: { period: Period; sport: SportFilter }) {
  const q = useAnalysis(period, sport);
  if (q.isError) return <Tile className="lg:col-span-12" title="Análise de performance"><p className="text-sm text-ink-2">{(q.error as Error).message}</p></Tile>;
  const a = q.data;
  return (
    <>
      <Tile className="sm:col-span-2 lg:col-span-5" title="Volume e consistência">
        {a ? <VolumeChart data={a.volume} height={240} /> : <Skeleton className="h-60" />}
      </Tile>
      <Tile className="lg:col-span-4" title="Pace x frequência cardíaca">
        {a ? <PaceVsHr points={a.paceVsHr} /> : <Skeleton className="h-64" />}
      </Tile>
      <Tile className="lg:col-span-3" title="Zonas de frequência cardíaca">
        {a ? <ZonesBars zones={a.zones} /> : <Skeleton className="h-40" />}
      </Tile>
    </>
  );
}
