import { Button, Sheet, Skeleton, Tile } from '@hub/ui';
import { useState } from 'react';
import type { Period, SportFilter } from '../../../shared/api-types';
import { useActivities, useActivity } from '../../api';
import { formatDuration, formatKm, formatNumber, SPORT_LABEL, weatherLabel } from '../../lib/ui-format';
import { ZonesBars } from '../analysis/ZonesBars';
import { ActivityRows, speedOrPace } from './ActivityRows';

const SPLIT_LABEL: Record<string, string> = {
  INTERVAL_ACTIVE: 'Esforço',
  INTERVAL_RECOVERY: 'Recuperação',
  INTERVAL_WARMUP: 'Aquecimento',
  INTERVAL_COOLDOWN: 'Desaquecimento',
  RWD_RUN: 'Correndo',
  RWD_WALK: 'Caminhando',
  RWD_STAND: 'Parado',
};

function Detail({ id }: { id: number }) {
  const q = useActivity(id);
  const a = q.data;
  if (!a) return <Skeleton className="h-80" />;
  const z = a.zones;
  const fastest = [
    ['1 km', a.fastest.k1],
    ['5 km', a.fastest.k5],
    ['10 km', a.fastest.k10],
    ['21 km', a.fastest.k21],
  ].filter(([, v]) => v !== null) as [string, number][];
  const stats: [string, string][] = [
    ['Distância', a.distanceM > 0 ? formatKm(a.distanceM) : '—'],
    ['Duração', formatDuration(a.durationS)],
    ['Ritmo', speedOrPace(a)],
    ['FC média / máx.', a.avgHr === null ? '—' : `${Math.round(a.avgHr)} / ${a.maxHr === null ? '—' : Math.round(a.maxHr)} bpm`],
    ['Elevação', a.elevationGainM === null ? '—' : `${Math.round(a.elevationGainM)} m`],
    ['Carga de treino', formatNumber(a.trainingLoad, 0)],
    ['Efeito aeróbico / anaeróbico', a.aerobicTe === null ? '—' : `${formatNumber(a.aerobicTe, 1)} / ${formatNumber(a.anaerobicTe, 1)}`],
    ['VO2 máx. no treino', formatNumber(a.vo2max, 0)],
  ];
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {stats.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-ink-3">{k}</dt>
            <dd className="numeral text-lg">{v}</dd>
          </div>
        ))}
      </dl>
      {a.weatherFull && (
        <section>
          <h3 className="mb-2 text-sm text-ink-2">Clima no início</h3>
          <p className="numeral">
            {weatherLabel(a.weatherFull.code)}, {formatNumber(a.weatherFull.tempC, 0)} °C (sensação {formatNumber(a.weatherFull.apparentC, 0)} °C), umidade{' '}
            {formatNumber(a.weatherFull.humidity, 0)}%, vento {formatNumber(a.weatherFull.windKmh, 0)} km/h
          </p>
        </section>
      )}
      {z.z1S !== null && (
        <section>
          <h3 className="mb-3 text-sm text-ink-2">Zonas de frequência cardíaca</h3>
          <ZonesBars zones={{ z1S: z.z1S ?? 0, z2S: z.z2S ?? 0, z3S: z.z3S ?? 0, z4S: z.z4S ?? 0, z5S: z.z5S ?? 0 }} />
        </section>
      )}
      {fastest.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm text-ink-2">Melhores trechos</h3>
          <ul className="grid grid-cols-2 gap-2">
            {fastest.map(([k, v]) => (
              <li key={k} className="flex justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-ink-2">{k}</span>
                <span className="numeral">{formatDuration(v)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {a.splitSummaries && a.splitSummaries.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm text-ink-2">Trechos por tipo</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {a.splitSummaries.map((s, i) => (
              <li key={i} className="flex justify-between border-t border-line py-1.5">
                <span className="text-ink-2">{SPLIT_LABEL[s.splitType] ?? s.splitType}</span>
                <span className="numeral">
                  {s.distance ? formatKm(s.distance) : '—'} em {s.duration ? formatDuration(s.duration) : '—'}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-3">Splits por quilômetro não estão disponíveis pela API pessoal da Garmin.</p>
        </section>
      )}
    </div>
  );
}

export function Activities({ period, sport }: { period: Period; sport: SportFilter }) {
  const q = useActivities(period, sport);
  const [open, setOpen] = useState<number | null>(null);
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const current = items.find((i) => i.id === open);
  return (
    <Tile className="sm:col-span-2 lg:col-span-12" title="Atividades" aside={sport === 'all' ? undefined : SPORT_LABEL[sport]}>
      {q.isPending ? (
        <Skeleton className="h-64" />
      ) : q.isError ? (
        <p className="text-sm text-ink-2">{(q.error as Error).message}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-sm text-ink-2">Nenhuma atividade no período. Tente um período maior ou aguarde a sincronização com a Garmin.</p>
      ) : (
        <>
          <ActivityRows items={items} onOpen={setOpen} />
          {q.hasNextPage && (
            <Button onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage} className="self-center">
              Carregar mais
            </Button>
          )}
        </>
      )}
      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title={current?.name ?? 'Atividade'} description={current ? current.startLocal.replace('T', ' ').slice(0, 16) : undefined}>
        {open !== null && <Detail id={open} />}
      </Sheet>
    </Tile>
  );
}
