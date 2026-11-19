import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Previous / next arrows around a month title; refs are ascending. */
export function MonthNav({ refs, current, onChange, title, subtitle, prevLabel = 'Mês anterior', nextLabel = 'Próximo mês' }: {
  refs: string[];
  current: string;
  onChange: (ref: string) => void;
  title: string;
  subtitle?: string;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const i = refs.indexOf(current);
  const btn = 'grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2 hover:text-ink disabled:opacity-40';
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label={prevLabel} disabled={i <= 0} onClick={() => onChange(refs[i - 1]!)} className={btn}>
        <ChevronLeft size={18} aria-hidden />
      </button>
      <div className="min-w-0 flex-1 sm:flex-none">
        <h2 className="text-xl font-bold text-ink first-letter:uppercase">{title}</h2>
        {subtitle && <p className="text-sm text-ink-3">{subtitle}</p>}
      </div>
      <button type="button" aria-label={nextLabel} disabled={i === refs.length - 1} onClick={() => onChange(refs[i + 1]!)} className={btn}>
        <ChevronRight size={18} aria-hidden />
      </button>
    </div>
  );
}
