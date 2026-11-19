import { Segmented } from '@hub/ui';
import type { Period, SportFilter } from '../../../shared/api-types';

const PERIODS: { value: Period; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '1y', label: '1A' },
];
const SPORTS: { value: SportFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'running', label: 'Corrida' },
  { value: 'strength', label: 'Força' },
  { value: 'cycling', label: 'Ciclismo' },
];

interface Props {
  period: Period;
  sport: SportFilter;
  onPeriod: (p: Period) => void;
  onSport: (s: SportFilter) => void;
}

/** Heads the part of the dashboard the period and sport filter: the analysis charts and the activity list. */
export function AnalysisFilters({ period, sport, onPeriod, onSport }: Props) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-3 sm:col-span-2 lg:col-span-12">
      <h2 className="text-2xl font-extrabold tracking-[-0.02em]">Análise dos treinos</h2>
      <div className="-mx-4 flex w-[calc(100%+2rem)] items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:thin] md:mx-0 md:w-auto md:flex-wrap md:overflow-visible md:p-0 [&>*]:shrink-0">
        <Segmented label="Período" value={period} options={PERIODS} onChange={onPeriod} />
        <Segmented label="Esporte" value={sport} options={SPORTS} onChange={onSport} />
      </div>
    </div>
  );
}
