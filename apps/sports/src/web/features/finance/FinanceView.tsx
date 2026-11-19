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
  topMerchants,
} from '../../../shared/finance/analysis';
import type { FinanceDTO } from '../../../shared/finance/types';
import { monthLabel, shortDayBR, shortMonth } from '../../lib/ui-format';
import { CategoryRanking } from './CategoryRanking';
import { FixedCharges, Installments, LimitCard, TopMerchants } from './Details';
import { CommitmentKpi, CompositionKpi, InvestmentsKpi, TotalKpi } from './Kpis';
import { MonthlyChart } from './MonthlyChart';
import { categoryColors } from './shared';
import { Transactions } from './Transactions';

/** Statements analysed together for "where the money went". */
const RECENT = 6;

/** The whole Financeiro dashboard for the data given; opens on the latest statement. */
export function FinanceView({ data }: { data: FinanceDTO }) {
  const statements = useMemo(() => [...data.statements].sort((a, b) => a.ref.localeCompare(b.ref)), [data.statements]);
  const [picked, setPicked] = useState<string | null>(null);
  const series = useMemo(() => monthlySeries(statements), [statements]);
  const colorOf = useMemo(() => categoryColors(series.categories), [series.categories]);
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

  const ref = picked && statements.some((s) => s.ref === picked) ? picked : statements.at(-1)!.ref;
  const i = statements.findIndex((s) => s.ref === ref);
  const s = statements[i]!;
  const m = monthSummary(statements, ref);
  const projection = installmentProjection(s, 12);
  const recent = statements.slice(Math.max(0, i - RECENT + 1), i + 1);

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

      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        <TotalKpi m={m} s={s} prevRef={i > 0 ? statements[i - 1]!.ref : null} months={Math.min(i, 6)} />
        <CompositionKpi m={m} />
        <CommitmentKpi s={s} projected12={projection.reduce((t, p) => t + p.amount, 0)} />
        <InvestmentsKpi balances={data.balances} />
        <MonthlyChart series={series} selected={ref} onSelect={setPicked} colorOf={colorOf} />
        <CategoryRanking
          key={ref}
          rows={categoryRanking(statements, ref)}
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
        <TopMerchants items={topMerchants(recent, 10)} span={recent.length > 1 ? `${shortMonth(recent[0]!.ref)} a ${shortMonth(ref)}` : shortMonth(ref)} colorOf={colorOf} />
        <LimitCard series={limits.filter((l) => l.ref <= ref)} intl={intl} limitTotal={data.limitTotal} />
        <Transactions key={`t-${ref}`} statement={s} colorOf={colorOf} />
      </div>
    </div>
  );
}
