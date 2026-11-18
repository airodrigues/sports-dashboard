import { Tile } from '@hub/ui';
import { Scale } from 'lucide-react';
import { useState } from 'react';
import type { BodyDelta, OverviewDTO } from '../../../shared/api-types';
import { daysSinceLabel, formatDelta, formatNumber } from '../../lib/ui-format';
import { Sparkline } from '../Sparkline';

const MAIN = [
  { key: 'weightKg', label: 'Peso', unit: 'kg' },
  { key: 'fatPct', label: 'Gordura', unit: '%' },
  { key: 'muscleKg', label: 'Massa muscular', unit: 'kg' },
  { key: 'visceralFat', label: 'Gordura visceral', unit: '' },
] as const;

export const BODY_OTHERS: Record<string, { label: string; unit: string }> = {
  bmi: { label: 'IMC', unit: '' },
  boneKg: { label: 'Massa óssea', unit: 'kg' },
  bmrKcal: { label: 'Taxa metabólica basal', unit: 'kcal' },
  bodyAge: { label: 'Idade corporal', unit: 'anos' },
  waterPct: { label: 'Água corporal', unit: '%' },
  skeletalMusclePct: { label: 'Músculo esquelético', unit: '%' },
  proteinPct: { label: 'Proteína', unit: '%' },
};

const withUnit = (v: number | null, unit: string) => (v === null ? '—' : `${formatNumber(v, 1)}${unit ? ` ${unit}` : ''}`);

function Row({ label, unit, d }: { label: string; unit: string; d: BodyDelta }) {
  return (
    <tr aria-label={label} className="border-t border-line first:border-t-0">
      <th scope="row" className="py-2.5 pr-3 text-left text-sm font-normal text-ink-2">
        {label}
      </th>
      <td className="numeral py-2.5 pr-3 text-right text-lg">{withUnit(d.latest, unit)}</td>
      <td className="numeral py-2.5 pr-3 text-right text-sm text-ink-2">{formatDelta(d.vsPrevious)}</td>
      <td className="numeral py-2.5 pr-3 text-right text-sm text-ink-2">{formatDelta(d.vs3Months)}</td>
      <td className="hidden w-24 py-2.5 sm:table-cell">
        <Sparkline points={d.series.map((p) => p.value)} />
      </td>
    </tr>
  );
}

export function BodyEvolution({ body }: { body: OverviewDTO['body'] }) {
  const [more, setMore] = useState(false);
  const others = Object.entries(body.others).filter(([, d]) => d && d.latest !== null) as [string, BodyDelta][];
  return (
    <Tile className="sm:col-span-2 lg:col-span-5" title="Composição corporal" aside={body.latestAt ? `última ${daysSinceLabel(body.daysSince)}` : undefined}>
      {body.latestAt === null ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-4 text-center">
          <span className="grid size-16 place-items-center rounded-2xl border-2 border-accent/70 text-accent" aria-hidden>
            <Scale size={30} />
          </span>
          <p className="max-w-[280px] text-sm text-ink-2">Registre a pesagem semanal da balança para acompanhar peso, gordura e massa muscular.</p>
          <div className="grid w-full grid-cols-3 gap-2.5">
            {[
              ['Peso', '— kg'],
              ['Gordura', '— %'],
              ['Músculo', '— kg'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-dashed border-line-strong p-2.5 text-left">
                <div className="text-xs text-ink-3">{label}</div>
                <div className="numeral text-ink-2">{value}</div>
              </div>
            ))}
          </div>
          <a href="/composicao" className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">
            Registrar medição
          </a>
        </div>
      ) : (
        <>
          <table className="w-full">
            <thead>
              <tr className="text-xs text-ink-3">
                <th className="sr-only">Indicador</th>
                <th className="pb-1 pr-3 text-right font-normal">Atual</th>
                <th className="pb-1 pr-3 text-right font-normal">vs. anterior</th>
                <th className="pb-1 pr-3 text-right font-normal">3 meses</th>
                <th className="hidden pb-1 sm:table-cell">
                  <span className="sr-only">Tendência</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {MAIN.map((m) => (
                <Row key={m.key} label={m.label} unit={m.unit} d={body.main[m.key]} />
              ))}
              {more && others.map(([k, d]) => <Row key={k} label={BODY_OTHERS[k]?.label ?? k} unit={BODY_OTHERS[k]?.unit ?? ''} d={d} />)}
            </tbody>
          </table>
          <div className="flex items-center justify-between gap-3">
            {others.length > 0 ? (
              <button className="min-h-11 text-sm text-ink-2 hover:text-ink" onClick={() => setMore((v) => !v)} aria-expanded={more}>
                {more ? 'Mostrar menos' : `Mais ${others.length} indicadores`}
              </button>
            ) : (
              <span />
            )}
            <a href="/composicao" className="inline-flex min-h-11 items-center text-sm text-ink-2 hover:text-ink">
              Nova medição
            </a>
          </div>
        </>
      )}
    </Tile>
  );
}
