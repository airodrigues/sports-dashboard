import { Tile } from '@hub/ui';
import { Footprints } from 'lucide-react';
import type { StepsSummary } from '../../../shared/metrics/steps';
import { formatNumber } from '../../lib/ui-format';
import { Chip } from './Vitals';

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const dayLabel = (iso: string) => weekday.format(new Date(`${iso}T00:00:00Z`)).replace('.', '');
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Tallest bar, in px; the value label sits on top of each bar. */
const BAR_MAX = 40;

/** Rounded count for the label over a bar: 6990 → "7,0k"; under a thousand, the count itself. */
const short = (v: number) => (v < 1000 ? String(v) : `${formatNumber(v / 1000, 1)}k`);

/**
 * Steps so far today, the week leading to today and the average of the seven complete days before.
 * Each bar carries its rounded value on top (phones have no hover) and the exact count as a tooltip.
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
        <ol aria-label="Passos nos últimos 7 dias" className="grid grid-cols-7 items-end gap-1.5">
          {week.map((p, i) => {
            const isToday = i === week.length - 1;
            const day = isToday ? 'hoje' : dayLabel(p.date);
            return (
              <li
                key={p.date}
                title={`${day}, ${dayMonth(p.date)}: ${p.value === null ? 'sem leitura' : `${formatNumber(p.value, 0)} passos`}`}
                className="flex min-w-0 flex-col items-stretch gap-1 text-center"
              >
                <span className={`numeral text-[10px] leading-none ${isToday ? 'text-ink' : 'text-ink-2'}`}>{p.value === null ? '—' : short(p.value)}</span>
                <span
                  data-testid="steps-bar"
                  data-today={isToday ? '' : undefined}
                  aria-hidden
                  className={`self-stretch rounded-[var(--radius-dot)] ${isToday ? 'bg-ink' : 'bg-ink/35'}`}
                  style={{ height: p.value === null ? '2px' : `${(p.value / max) * BAR_MAX}px` }}
                />
                <span className="text-[11px] leading-none text-ink-2">{day}</span>
              </li>
            );
          })}
        </ol>
      )}
      {today === null && <p className="text-sm text-ink-2">Sem leitura de hoje.</p>}
      {steps?.avg7d != null && <p className="text-sm text-ink-2">{`Média dos últimos 7 dias: ${formatNumber(steps.avg7d, 0)}.`}</p>}
    </Tile>
  );
}
