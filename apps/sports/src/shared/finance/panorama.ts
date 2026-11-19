import { spend } from './analysis';
import { cashflow, combinedSpending, incomeBreakdown, type CashflowMonth } from './cashflow';
import type { FinanceDTO } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;
type Sums = { income: number; spending: number; card: number; account: number; surplus: number; invested: number };

export type Panorama = {
  /** Finished months that have both the card statement and the account: the base for every total. */
  months: CashflowMonth[];
  period: { from: string | null; to: string | null; count: number; skipped: string[] };
  totals: Sums;
  averages: Sums;
  /** Total surplus / total income over the period; null without income. */
  savingsRate: number | null;
  categories: { category: string; total: number; monthly: number; share: number }[];
  income: { category: string; amount: number }[];
  cumulative: { ref: string; surplus: number; cumulative: number }[];
  highlights: {
    priciestMonth: { ref: string; spending: number } | null;
    bestMonth: { ref: string; surplus: number } | null;
    biggestPurchase: { date: string; label: string; category: string; amount: number } | null;
    /** Installments already contracted for the next statements, from the latest statement that reports them. */
    committed: number | null;
  };
};

/**
 * The whole history at once. Totals and averages use only finished months (before `currentRef`) that have both
 * sources, so a month without the salary or without the bill never skews them; the others are listed as skipped.
 */
export function panorama(data: FinanceDTO, currentRef: string): Panorama {
  const flow = cashflow(data.statements, data.accountMonths);
  const months = flow.filter((m) => m.missing === null && m.ref < currentRef);
  const refs = new Set(months.map((m) => m.ref));
  const sum = (k: keyof Sums) => r2(months.reduce((t, m) => t + (k === 'surplus' ? m.surplus ?? 0 : k === 'card' ? m.cardBill : k === 'account' ? m.accountSpending : m[k]), 0));
  const totals: Sums = { income: sum('income'), spending: sum('spending'), card: sum('card'), account: sum('account'), surplus: sum('surplus'), invested: sum('invested') };
  const n = months.length;
  const avg = (v: number) => (n ? r2(v / n) : 0);
  const averages: Sums = { income: avg(totals.income), spending: avg(totals.spending), card: avg(totals.card), account: avg(totals.account), surplus: avg(totals.surplus), invested: avg(totals.invested) };

  const byCategory = new Map<string, number>();
  for (const ref of refs) {
    const s = data.statements.find((x) => x.ref === ref);
    const m = data.accountMonths.find((x) => x.ref === ref);
    for (const c of combinedSpending(s, m)) byCategory.set(c.category, r2((byCategory.get(c.category) ?? 0) + c.total));
  }
  const categories = [...byCategory]
    .filter(([, total]) => total > 0)
    .map(([category, total]) => ({ category, total, monthly: avg(total), share: totals.spending ? total / totals.spending : 0 }))
    .sort((a, b) => b.total - a.total);

  const byIncome = new Map<string, number>();
  for (const m of data.accountMonths.filter((x) => refs.has(x.ref))) for (const i of incomeBreakdown(m)) byIncome.set(i.category, r2((byIncome.get(i.category) ?? 0) + i.amount));
  const income = [...byIncome].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);

  let acc = 0;
  const cumulative = months.map((m) => ({ ref: m.ref, surplus: m.surplus!, cumulative: (acc = r2(acc + m.surplus!)) }));

  const purchases = [
    ...data.statements.filter((s) => refs.has(s.ref)).flatMap((s) => spend(s).filter((e) => e.kind === 'purchase').map((e) => ({ date: e.date, label: e.merchant ?? e.description, category: e.category || 'Outros', amount: e.amount }))),
    ...data.accountMonths.filter((m) => refs.has(m.ref)).flatMap((m) => m.entries.filter((e) => e.nature === 'expense').map((e) => ({ date: e.date, label: e.merchant ?? e.description, category: e.category || 'Outros', amount: -e.amount }))),
  ];
  const top = <T,>(xs: T[], v: (x: T) => number) => xs.reduce<T | null>((best, x) => (best === null || v(x) > v(best) ? x : best), null);
  const priciest = top(months, (m) => m.spending);
  const best = top(months, (m) => m.surplus!);
  const reporting = [...data.statements].sort((a, b) => a.ref.localeCompare(b.ref)).filter((s) => s.nextInstallments !== null).at(-1);

  return {
    months,
    period: { from: months[0]?.ref ?? null, to: months.at(-1)?.ref ?? null, count: n, skipped: flow.filter((m) => !refs.has(m.ref)).map((m) => m.ref) },
    totals,
    averages,
    savingsRate: totals.income > 0 ? totals.surplus / totals.income : null,
    categories,
    income,
    cumulative,
    highlights: {
      priciestMonth: priciest ? { ref: priciest.ref, spending: priciest.spending } : null,
      bestMonth: best ? { ref: best.ref, surplus: best.surplus! } : null,
      biggestPurchase: top(purchases, (p) => p.amount),
      committed: reporting ? r2(reporting.nextInstallments! + (reporting.otherInstallments ?? 0)) : null,
    },
  };
}
