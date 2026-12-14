import {Spending} from '../../Focus';
import { Tile } from '@hub/ui';
import { useMemo, useState } from 'react';
import { cashflow, combinedSpending, incomeBreakdown, type CashflowMonth } from '../../../shared/finance/cashflow';
import type { FinanceDTO } from '../../../shared/finance/types';
import { formatBRL, formatBRLShort, monthLabel, niceStep, shortMonth } from '../../lib/ui-format';
import { InvestmentsKpi } from './Kpis';
import { MonthNav } from './MonthNav';
import { colorsFor, Dot, pct, pickRef, summaryTileWidth, type MonthProps } from './shared';
import type { FinanceVisibility } from './visibility';

/** Sources are not categories: neutral tones, so a category colour never means "card" or "account". */
const CARD = 'var(--color-ink-2)';
const ACCOUNT = 'var(--color-ink-3)';
const INCOME = 'var(--color-good)';

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Income next to spending (card bill + account) for every month; the selected one is full strength. */
function CashflowChart({ months, selected, onSelect, showIncome }: { months: CashflowMonth[]; selected: string; onSelect: (ref: string) => void; showIncome: boolean }) {
  const W = 720;
  const H = 240;
  const LEFT = 58;
  const BOTTOM = 26;
  const TOP = 10;
  const max = Math.max(1, ...months.map((m) => showIncome ? Math.max(m.income, m.spending) : m.spending));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
  const slot = (W - LEFT) / Math.max(1, months.length);
  const bw = Math.min(26, slot * 0.3);
  const chartTitle = showIncome ? 'Receitas e gastos por mês' : 'Gastos por mês';
  const series = months.map((m) => `${shortMonth(m.ref)} ${showIncome ? `receitas ${formatBRL(m.income, true)}, ` : ''}gastos ${formatBRL(m.spending, true)}`);
  return (
    <Tile className="sm:col-span-2 lg:col-span-7" title={showIncome ? 'Receitas × gastos' : chartTitle} aside="gastos = fatura do mês + conta">
      <div className="-mx-1 overflow-x-auto px-1">
        <svg className="min-w-[560px]" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`${chartTitle}: ${series.join('; ')}`}>
          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
              <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
                {formatBRLShort(v)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const center = LEFT + i * slot + slot / 2;
            const spendingX = showIncome ? center + 2 : center - bw / 2;
            const active = m.ref === selected;
            const hCard = y(0) - y(m.cardBill);
            const hAcc = y(0) - y(m.accountSpending);
            return (
              <g key={m.ref} className="cursor-pointer" opacity={active ? 1 : 0.45} onClick={() => onSelect(m.ref)}>
                <rect x={LEFT + i * slot} y={TOP} width={slot} height={H - TOP - BOTTOM} fill="transparent" />
                {showIncome && m.income > 0 && <rect className="anim-grow-y" x={center - bw - 2} y={y(m.income)} width={bw} height={y(0) - y(m.income)} rx="3" fill={INCOME} />}
                {m.cardBill > 0 && <rect className="anim-grow-y" x={spendingX} y={y(m.cardBill)} width={bw} height={Math.max(0, hCard - 2)} rx="3" fill={CARD} />}
                {m.accountSpending > 0 && <rect className="anim-grow-y" x={spendingX} y={y(m.cardBill + m.accountSpending)} width={bw} height={Math.max(0, hAcc - (m.cardBill > 0 ? 2 : 0))} rx="3" fill={ACCOUNT} />}
                <text x={center} y={H - 8} textAnchor="middle" fontSize="11" fill={active ? 'var(--color-ink)' : 'var(--color-ink-3)'} fontWeight={active ? 700 : 400}>
                  {shortMonth(m.ref)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        {showIncome && <li className="flex items-center gap-1.5"><Dot color={INCOME} />receitas</li>}
        <li className="flex items-center gap-1.5"><Dot color={CARD} />fatura do cartão</li>
        <li className="flex items-center gap-1.5"><Dot color={ACCOUNT} />gastos da conta</li>
      </ul>
    </Tile>
  );
}

/** The whole month: income, spending (card + account), what was left, how much went to investments. */
export function FinanceOverview({ data, month: shared, onMonth, hideIncome = false, hideInvestments = false }: { data: FinanceDTO } & MonthProps & Partial<FinanceVisibility>) {
  const flow = useMemo(() => cashflow(data.statements, data.accountMonths), [data.statements, data.accountMonths]);
  const [local, setLocal] = useState<string | null>(null);
  const picked = shared !== undefined ? shared : local;
  const setPicked = onMonth ?? setLocal;
  if (flow.length === 0) {
    return (
      <Tile title="Nada importado ainda">
        <p className="text-sm text-ink-2">Importe o CSV do mês para ver receitas, gastos e o que sobrou.</p>
      </Tile>
    );
  }
  // Opens on the last month already over (the current one has the bill but not the salary yet; a bill due
  // next month may already be imported), preferring one with both the bill and the account.
  const past = flow.filter((x) => x.ref < thisMonth());
  const ref = pickRef(flow.map((m) => m.ref), picked, (past.filter((x) => x.missing === null).at(-1) ?? past.at(-1) ?? flow.at(-1)!).ref);
  const m = flow.find((x) => x.ref === ref)!;
  const month = data.accountMonths.find((x) => x.ref === ref);
  const statement = data.statements.find((x) => x.ref === ref);
  const income = month ? incomeBreakdown(month) : [];
  const spend = combinedSpending(statement, month);
  const maxSpend = Math.max(1, ...spend.map((x) => x.total));
  const colorOf = colorsFor(data);
  // A size container, so a KPI number shrinks with its tile instead of being clipped.
  const kpi = `@container ${summaryTileWidth(hideIncome, hideInvestments)}`;
  const notes = [ref === thisMonth() && 'mês em andamento', ref > thisMonth() && 'mês que ainda não começou', !month && 'sem extrato da conta', !statement && 'sem fatura do cartão'].filter(Boolean).join(' · ');

  return (
    <div className="flex flex-col gap-5">
      <MonthNav refs={flow.map((x) => x.ref)} current={ref} onChange={setPicked} title={`Resumo de ${monthLabel(ref)}`} subtitle={notes || undefined} />
      <Spending rows={spend} colorOf={colorOf} />
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        {!hideIncome && (
          <Tile className={kpi} title="Receitas" data-testid="kpi-income">
            <p className="numeral num-kpi">{formatBRL(m.income)}</p>
            <p className="text-sm text-ink-3">{income.length ? income.map((x) => `${x.category.toLowerCase()} ${formatBRL(x.amount, x.amount >= 100)}`).join(' · ') : 'nenhuma receita no mês'}</p>
          </Tile>
        )}
        {/* One compact hero per tab, in one ink: the surplus; with income hidden, spending is the number the tab is about. */}
        <Tile hero={hideIncome} className={kpi} title="Gastos" data-testid="kpi-spending">
          <p className="numeral num-kpi">{formatBRL(m.spending)}</p>
          <p className={hideIncome ? 'text-sm font-medium' : 'text-sm text-ink-3'}>{`cartão ${formatBRL(m.cardBill)} · conta ${formatBRL(m.accountSpending)}`}</p>
        </Tile>
        {!hideIncome && (
          <Tile hero className={kpi} title="Sobrou" data-testid="kpi-surplus">
            {/* A negative surplus is told by its sign: no status color inside a hero. */}
            <p className="numeral num-kpi">{m.surplus === null ? '—' : formatBRL(m.surplus)}</p>
            <p className="text-sm font-medium">
              {m.missing === 'account' ? 'falta o extrato da conta deste mês' : m.missing === 'card' ? 'falta a fatura do cartão deste mês' : m.savingsRate === null ? 'sem receita no mês' : `${pct(m.savingsRate)} da receita`}
            </p>
          </Tile>
        )}
        {!hideInvestments && <InvestmentsKpi className={kpi} balances={data.balances} invested={m.invested} />}
        <CashflowChart months={flow} selected={ref} onSelect={setPicked} showIncome={!hideIncome} />
        <Tile className="sm:col-span-2 lg:col-span-5" title="Para onde foi o dinheiro" aside="cartão + conta">
          {spend.length === 0 ? (
            <p className="text-sm text-ink-2">Nenhum gasto neste mês.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {spend.slice(0, 9).map((x) => (
                <li key={x.category} className="flex flex-col gap-1 text-sm">
                  <span className="flex items-center gap-2">
                    <Dot color={colorOf(x.category)} category={x.category} />
                    <span className="min-w-0 flex-1 truncate text-ink">{x.category}</span>
                    <span className="numeral font-semibold">{formatBRL(x.total, true)}</span>
                  </span>
                  <span className="flex h-1.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${x.category}: cartão ${formatBRL(x.card)}, conta ${formatBRL(x.account)}`}>
                    <span className="anim-grow-x h-full" data-cat={x.category} style={{ width: `${(Math.max(0, x.card) / maxSpend) * 100}%`, background: colorOf(x.category) }} />
                    <span className="anim-grow-x h-full opacity-45" data-cat={x.category} style={{ width: `${(Math.max(0, x.account) / maxSpend) * 100}%`, background: colorOf(x.category) }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-ink-3">Na barra, a parte forte é o cartão e a clara, a conta.</p>
        </Tile>
      </div>
    </div>
  );
}
