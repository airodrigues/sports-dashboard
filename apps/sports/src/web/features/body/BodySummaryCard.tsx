import { Link } from '@tanstack/react-router';
import { ChevronRight, Scale } from 'lucide-react';
import type { BodySnapshot, OverviewDTO } from '../../../shared/api-types';
import { daysSinceLabel, formatDelta, formatNumber } from '../../lib/ui-format';

type Key = 'weightKg' | 'fatPct' | 'subcutaneousFatPct' | 'muscleKg';
/** −1: lower is better, +1: higher is better, 0: neutral (colour only, the sign is always shown). */
const METRICS: { key: Key; label: string; unit: string; dir: -1 | 0 | 1 }[] = [
  { key: 'weightKg', label: 'Peso', unit: 'kg', dir: 0 },
  { key: 'fatPct', label: 'Gordura', unit: '%', dir: -1 },
  { key: 'subcutaneousFatPct', label: 'Subcutânea', unit: '%', dir: -1 },
  { key: 'muscleKg', label: 'Músculo', unit: 'kg', dir: 1 },
];

function deltaClass(d: number | null, dir: -1 | 0 | 1): string {
  if (d === null || dir === 0 || Number(d.toFixed(1)) === 0) return 'text-ink-2';
  return d * dir > 0 ? 'text-[#5fd393]' : 'text-[#fb7185]';
}

const tileClass = 'tile sm:col-span-2 lg:col-span-5 flex flex-col gap-4 p-5 transition-colors hover:border-line-strong';

/** Main-panel card: the four headline body metrics; the whole card opens the Composição dashboard. */
export function BodySummaryCard({ body }: { body: OverviewDTO['body'] }) {
  const { latest, previous } = body;
  if (!latest)
    return (
      <Link to="/composicao" className={tileClass} aria-label="Composição corporal: importar ou registrar a primeira medição">
        <h2 className="text-[15px] font-semibold text-ink">Composição corporal</h2>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border-2 border-accent/70 text-accent" aria-hidden>
            <Scale size={26} />
          </span>
          <p className="max-w-[260px] text-sm text-ink-2">Importe o arquivo do Fitdays ou registre a pesagem para acompanhar peso, gordura e músculo.</p>
          <span className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">Importar ou registrar</span>
        </div>
      </Link>
    );
  return (
    <Link to="/composicao" className={tileClass} aria-label="Composição corporal: abrir o painel completo">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Composição corporal</h2>
        <span className="inline-flex items-center gap-1 text-sm whitespace-nowrap text-ink-2">
          {`última ${daysSinceLabel(body.daysSince)}`}
          <ChevronRight size={15} aria-hidden />
        </span>
      </header>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5">
        {METRICS.map(({ key, label, unit, dir }) => {
          const v = latest[key];
          const p = previous?.[key as keyof BodySnapshot] ?? null;
          const d = v !== null && p !== null ? v - p : null;
          return (
            <div key={key}>
              <div className="text-xs text-ink-3">{label}</div>
              <div className="flex items-baseline gap-1">
                <span className="numeral text-[30px] leading-tight">{formatNumber(v, 1)}</span>
                {v !== null && <span className="text-sm text-ink-2">{unit}</span>}
              </div>
              <div className="text-xs text-ink-2">
                <span className={`numeral font-bold ${deltaClass(d, dir)}`}>{formatDelta(d, 1)}</span> vs anterior
              </div>
            </div>
          );
        })}
      </div>
      {latest.bodyScore !== null && <p className="text-xs text-ink-3">Pontuação {formatNumber(latest.bodyScore, 0)}/100 · toque para abrir o painel completo</p>}
    </Link>
  );
}
