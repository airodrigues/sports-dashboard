import {Spending} from '../../Focus';
import { Tile } from '@hub/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { accountRanking, incomeBreakdown } from '../../../shared/finance/cashflow';
import type { AccountMonth, AccountNature } from '../../../shared/finance/types';
import { request } from '../../api';
import { formatBRL, monthLabel, shortDayBR, shortMonth } from '../../lib/ui-format';
import { CategoryRanking } from './CategoryRanking';
import { MonthNav } from './MonthNav';
import { colorsFor, Dot, pickRef, type MonthProps } from './shared';
import { isInvestmentMovement, type FinanceVisibility } from './visibility';

const NATURE: Record<AccountNature, { label: string; className: string }> = {
  income: { label: 'receita', className: 'bg-good/15 text-good-ink' },
  expense: { label: 'gasto', className: 'bg-warn/15 text-warn-ink' },
  transfer: { label: 'movimentação', className: 'bg-raised text-ink-3' },
};

/** The checking account month by month: spending by category, income, and every movement with its nature. */
export function AccountView({ months, colorOf: shared, month, onMonth, hideIncome = false, hideInvestments = false }: { months: AccountMonth[]; colorOf?: (c: string) => string } & MonthProps & Partial<FinanceVisibility>) {
  const sorted = useMemo(() => [...months].sort((a, b) => a.ref.localeCompare(b.ref)), [months]);
  const [local, setLocal] = useState<string | null>(null);
  const picked = month !== undefined ? month : local;
  const setPicked = onMonth ?? setLocal;
  const own = useMemo(() => colorsFor({ statements: [], accountMonths: sorted }), [sorted]);
  const colorOf = shared ?? own;
  const qc = useQueryClient();
  const [deleteError, setDeleteError] = useState(false);

  if (sorted.length === 0) {
    return (
      <Tile title="Nenhum mês da conta importado ainda">
        <p className="text-sm text-ink-2">Importe o CSV com as linhas "conta" do extrato. Cada mês importado aparece aqui.</p>
      </Tile>
    );
  }

  const ref = pickRef(sorted.map((m) => m.ref), picked, sorted.at(-1)!.ref);
  const m = sorted.find((x) => x.ref === ref)!;
  const entries = m.entries.filter((e) => !(hideIncome && e.nature === 'income') && !(hideInvestments && isInvestmentMovement(e)));
  const inflow = entries.filter((e) => e.amount > 0).reduce((t, e) => t + e.amount, 0);
  const outflow = -entries.filter((e) => e.amount < 0).reduce((t, e) => t + e.amount, 0);
  const income = incomeBreakdown({ ...m, entries });
  const visible = entries.length < m.entries.length ? ' exibidas' : '';
  const spendingWidth = hideIncome ? 'sm:col-span-2 lg:col-span-12' : 'sm:col-span-2 lg:col-span-7';
  const rows = accountRanking(sorted, ref);
  const remove = async () => {
    if (!confirm(`Excluir os ${m.entries.length} movimentos da conta de ${shortMonth(ref)}? Para trazê-los de volta, importe o CSV de novo.`)) return;
    setDeleteError(false);
    try {
      await request(`/api/finance/account/${ref}`, { method: 'DELETE' });
      await qc.invalidateQueries({ queryKey: ['finance'] });
    } catch {
      setDeleteError(true);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <MonthNav
        refs={sorted.map((x) => x.ref)}
        current={ref}
        onChange={setPicked}
        title={`Conta corrente de ${monthLabel(ref)}`}
        subtitle={`${entries.length} movimentos · entradas${visible} ${formatBRL(inflow)} · saídas${visible} ${formatBRL(outflow)}`}
      />
      <Spending rows={rows} colorOf={colorOf} />
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        {rows.length > 0 ? (
          <CategoryRanking
            key={ref}
            title="Gastos da conta por categoria"
            aside="vs média dos meses anteriores"
            className={spendingWidth}
            rows={rows}
            colorOf={colorOf}
            itemsOf={(c) =>
              m.entries
                .filter((e) => e.nature === 'expense' && (e.category || 'Outros') === c)
                .map((e, k) => ({ key: `${e.date}-${k}`, date: e.date, label: e.merchant ?? e.description, amount: -e.amount }))
            }
          />
        ) : (
          <Tile className={spendingWidth} title="Gastos da conta por categoria">
            <p className="text-sm text-ink-2">Nenhum gasto na conta neste mês.</p>
          </Tile>
        )}
        {!hideIncome && (
          <Tile className="sm:col-span-2 lg:col-span-5" title="Receitas do mês" aside={formatBRL(income.reduce((t, x) => t + x.amount, 0))}>
            {income.length === 0 ? (
              <p className="text-sm text-ink-2">{hideInvestments ? 'Nenhuma receita para exibir neste mês.' : 'Nenhuma receita registrada neste mês.'}</p>
            ) : (
              <ul className="flex flex-col">
                {income.map((x) => (
                  <li key={x.category} className="flex justify-between gap-3 border-t border-line py-2 text-sm first:border-t-0">
                    <span className="text-ink">{x.category}</span>
                    <span className="numeral font-semibold">{formatBRL(x.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Tile>
        )}
        <Tile className="sm:col-span-2 lg:col-span-12" title="Movimentos da conta" aside={`${entries.length} movimentos`}>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="text-xs text-ink-3">
                <tr>
                  <th className="px-1 py-2 text-left font-normal">Data</th>
                  <th className="px-1 py-2 text-left font-normal">Movimento</th>
                  <th className="px-1 py-2 text-left font-normal">Categoria</th>
                  <th className="px-1 py-2 text-left font-normal">Natureza</th>
                  <th className="px-1 py-2 text-right font-normal">Valor</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 && <tr><td colSpan={5} className="py-2 text-ink-2">Nenhum movimento para exibir.</td></tr>}
                {entries.sort((a, b) => b.date.localeCompare(a.date)).map((e, k) => (
                  <tr key={`${e.date}-${k}`} className="border-t border-line">
                    <td className="numeral px-1 py-2 text-ink-2">{shortDayBR(e.date)}</td>
                    <td className="px-1 py-2">
                      <span className="text-ink">{e.merchant ?? e.description}</span>
                      <span className="block text-xs text-ink-3">{e.kind}</span>
                    </td>
                    <td className="px-1 py-2">
                      <span className="inline-flex items-center gap-1.5 text-ink-2">
                        {e.nature === 'expense' && <Dot color={colorOf(e.category || 'Outros')} category={e.category || 'Outros'} />}
                        {e.category || 'Outros'}
                      </span>
                    </td>
                    <td className="px-1 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${NATURE[e.nature].className}`}>{NATURE[e.nature].label}</span>
                    </td>
                    <td className={`numeral px-1 py-2 text-right ${e.amount > 0 ? 'text-good-ink' : ''}`}>{`${e.amount > 0 ? '+' : '−'}${formatBRL(Math.abs(e.amount))}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={() => void remove()} className="text-xs text-ink-3 underline-offset-2 hover:text-bad-ink hover:underline">
              {`Excluir ${visible ? 'todos ' : ''}os movimentos de ${shortMonth(ref)}`}
            </button>
          </div>
          {deleteError && (
            <p role="alert" className="text-sm text-warn-ink">
              Não foi possível excluir agora. Verifique a conexão e tente de novo.
            </p>
          )}
        </Tile>
      </div>
    </div>
  );
}
