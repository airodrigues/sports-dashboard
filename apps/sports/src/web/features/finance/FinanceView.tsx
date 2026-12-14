import {Spending} from '../../Focus';
import { Tile } from '@hub/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  activeInstallments,
  categoryRanking,
  installmentProjection,
  internationalSummary,
  limitSeries,
  monthlySeries,
  monthSummary,
  recurringCharges,
  paidInstallments,
} from '../../../shared/finance/analysis';
import type { FinanceDTO } from '../../../shared/finance/types';
import { monthLabel, shortDayBR } from '../../lib/ui-format';
import { CategoryRanking } from './CategoryRanking';
import { FixedCharges, Installments, LimitCard, PaidInstallments } from './Details';
import { CommitmentKpi, CompositionKpi, TotalKpi } from './Kpis';
import { MonthlyChart } from './MonthlyChart';
import { colorsFor, pickRef, type MonthProps } from './shared';
import { Transactions } from './Transactions';

/** The whole Financeiro dashboard for the data given; opens on the latest statement. */
export function FinanceView({ data, month, onMonth }: { data: FinanceDTO } & MonthProps) {
  const statements = useMemo(() => [...data.statements].sort((a, b) => a.ref.localeCompare(b.ref)), [data.statements]);
  const [local, setLocal] = useState<string | null>(null);
  const picked = month !== undefined ? month : local;
  const setPicked = onMonth ?? setLocal;
  const series = useMemo(() => monthlySeries(statements), [statements]);
  const colorOf = useMemo(() => colorsFor(data), [data]);
  const fixed = useMemo(() => recurringCharges(statements), [statements]);
  const limits = useMemo(() => limitSeries(statements), [statements]);
  const intl = useMemo(() => internationalSummary(statements), [statements]);

  if (statements.length === 0) {
    return (
      <Tile title="Nenhuma fatura importada ainda">
        <p className="text-sm text-ink-2">Importe o CSV do mês abaixo. O painel aparece assim que a primeira fatura entrar.</p>
      </Tile>
    );
  }

  const ref = pickRef(statements.map((s) => s.ref), picked, statements.at(-1)!.ref);
  const i = statements.findIndex((s) => s.ref === ref);
  const s = statements[i]!;
  const m = monthSummary(statements, ref);
  const ranking = categoryRanking(statements, ref);
  const projection = installmentProjection(s, 12);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Fatura anterior" disabled={i === 0} onClick={() => setPicked(statements[i - 1]!.ref)} className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2 hover:text-ink disabled:opacity-40">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <div className="min-w-0 flex-1 sm:flex-none">
          <h2 className="text-xl font-bold text-ink first-letter:uppercase">{`Fatura de ${monthLabel(ref)}`}</h2>
          <p className="text-sm text-ink-3">{`${s.card} · vence em ${shortDayBR(s.dueDate)}${s.closingDate ? ` · fechou em ${shortDayBR(s.closingDate)}` : ''}`}</p>
        </div>
        <button type="button" aria-label="Próxima fatura" disabled={i === statements.length - 1} onClick={() => setPicked(statements[i + 1]!.ref)} className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-2 hover:text-ink disabled:opacity-40">
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      <Spending rows={categoryRanking(statements,ref)} colorOf={colorOf} />
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        <TotalKpi m={m} s={s} prevRef={i > 0 ? statements[i - 1]!.ref : null} months={Math.min(i, 6)} />
        <CompositionKpi m={m} />
        <CommitmentKpi s={s} projected12={projection.reduce((t, p) => t + p.amount, 0)} />
        <MonthlyChart series={series} selected={ref} onSelect={setPicked} colorOf={colorOf} />
        <CategoryRanking
          key={ref}
          rows={ranking}
          itemsOf={(c) =>
            s.entries
              .filter((e) => e.kind !== 'payment' && (e.category || 'Outros') === c)
              .sort((a, b) => b.amount - a.amount)
              .map((e, k) => ({ key: `${e.date}-${k}`, date: e.date, label: e.merchant ?? e.description, tag: e.installmentN !== null ? `${e.installmentN}/${e.installmentTotal}` : undefined, amount: e.amount }))
          }
          colorOf={colorOf}
        />
        <Installments active={activeInstallments(s)} projection={projection} colorOf={colorOf} />
        <FixedCharges items={fixed} colorOf={colorOf} />
        <PaidInstallments data={paidInstallments(statements, ref)} colorOf={colorOf} />
        <LimitCard series={limits.filter((l) => l.ref <= ref)} intl={intl} limitTotal={data.limitTotal} />
        <Transactions key={`t-${ref}`} statement={s} colorOf={colorOf} />
      </div>
    </div>
  );
}
