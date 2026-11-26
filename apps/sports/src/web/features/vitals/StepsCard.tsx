import { Tile } from '@hub/ui';
import { Footprints } from 'lucide-react';
import type { StepsSummary } from '../../../shared/metrics/steps';
import { formatNumber } from '../../lib/ui-format';
import { Chip } from './Vitals';

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const dayLabel = (iso: string) => weekday.format(new Date(`${iso}T00:00:00Z`)).replace('.', '');

/**
 * Steps so far today, the week leading to today and the average of the seven complete days before.
 * The count of today is partial until the day ends, so the average is stated and never compared.
 * `steps` is undefined when the overview on screen was cached before the field existed.
 */
export function StepsCard({ steps }: { steps: StepsSummary | undefined }) {
  const today = steps?.today ?? null;
  const week = steps?.series7d ?? [];
  const max = Math.max(1, ...week.map((p) => p.value ?? 0));
  return (
    <Tile
      tone="blue"
      className="sm:col-span-1 lg:col-span-4"
      title={
        <span className="inline-flex items-center gap-2.5">
          <Chip>
            <Footprints size={15} aria-hidden />
          </Chip>
          Passos
        </span>
      }
    >
      <span className="numeral num-tone">{formatNumber(today, 0)}</span>
      {week.length > 0 && (
        <div>
          <div role="img" aria-label="Passos nos últimos 7 dias" className="grid h-12 grid-cols-7 items-end gap-1.5">
            {week.map((p, i) => {
              const isToday = i === week.length - 1;
              return (
                <span
                  key={p.date}
                  data-testid="steps-bar"
                  data-today={isToday ? '' : undefined}
                  className={`rounded-[var(--radius-dot)] ${isToday ? 'bg-ink' : 'bg-ink/35'}`}
                  style={{ height: p.value === null ? '2px' : `${(p.value / max) * 100}%` }}
                />
              );
            })}
          </div>
          <div aria-hidden className="mt-1 grid grid-cols-7 gap-1.5 text-center text-[11px] text-ink-2">
            {week.map((p, i) => (
              <span key={p.date}>{i === week.length - 1 ? 'hoje' : dayLabel(p.date)}</span>
            ))}
          </div>
        </div>
      )}
      {today === null && <p className="text-sm text-ink-2">Sem leitura de hoje.</p>}
      {steps?.avg7d != null && <p className="text-sm text-ink-2">{`Média dos últimos 7 dias: ${formatNumber(steps.avg7d, 0)}.`}</p>}
    </Tile>
  );
}
