import { spend } from './analysis';
import type { AccountMonth, FinanceStatement } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;
const HISTORY = 6;
/** Transfers into or out of investments: category "Investimentos" (any case, singular or plural). */
export const isInvestmentCategory = (c: string | null) => /^investimentos?$/i.test((c ?? '').trim());
const catOf = (c: string | null) => c || 'Outros';

export type CashflowMonth = {
  ref: string;
  income: number;
  /**
   * Charges of the card statement due this month (purchases, refunds, IOF). Not the amount to pay: a prepaid or
   * financed balance moves through the account as a transfer, so counting charges never misses nor doubles it.
   */
  cardBill: number;
  /** Account spending (refunds netted), positive. */
  accountSpending: number;
  spending: number;
  /** null when one side is missing: a surplus without the bill or without the account would mislead. */
  surplus: number | null;
  /** surplus / income, 3 decimals; null without income or without a surplus. */
  savingsRate: number | null;
  /** Applied minus redeemed this month (negative when more was redeemed). */
  invested: number;
  /** Which source this month lacks, if any. */
  missing: 'card' | 'account' | null;
};

/**
 * Month by month: income − charges of the card statement due that month − account spending = surplus.
 * Transfers (investments, the card payment, own accounts) never count as income or spending.
 */
export function cashflow(statements: FinanceStatement[], months: AccountMonth[]): CashflowMonth[] {
  const refs = [...new Set([...statements.map((s) => s.ref), ...months.map((m) => m.ref)])].sort();
  return refs.map((ref) => {
    const s = statements.find((x) => x.ref === ref);
    const m = months.find((x) => x.ref === ref);
    const entries = m?.entries ?? [];
    const income = r2(entries.filter((e) => e.nature === 'income').reduce((t, e) => t + e.amount, 0));
    const accountSpending = r2(-entries.filter((e) => e.nature === 'expense').reduce((t, e) => t + e.amount, 0));
    const cardBill = s ? r2(spend(s).reduce((t, e) => t + e.amount, 0)) : 0;
    const spending = r2(cardBill + accountSpending);
    const missing = !s ? 'card' : !m ? 'account' : null;
    const surplus = missing ? null : r2(income - spending);
    const invested = r2(-entries.filter((e) => e.nature === 'transfer' && isInvestmentCategory(e.category)).reduce((t, e) => t + e.amount, 0));
    const savingsRate = surplus !== null && income > 0 ? Math.round((surplus / income) * 1000) / 1000 : null;
    return { ref, income, cardBill, accountSpending, spending, surplus, savingsRate, invested, missing };
  });
}

/** The month's income by kind (salary, one-off, yields…), biggest first. */
export function incomeBreakdown(m: AccountMonth): { category: string; amount: number }[] {
  const by = new Map<string, number>();
  for (const e of m.entries.filter((x) => x.nature === 'income')) by.set(catOf(e.category), r2((by.get(catOf(e.category)) ?? 0) + e.amount));
  return [...by].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

function accountSpend(m: AccountMonth): Map<string, { amount: number; count: number }> {
  const by = new Map<string, { amount: number; count: number }>();
  for (const e of m.entries.filter((x) => x.nature === 'expense')) {
    const cur = by.get(catOf(e.category)) ?? { amount: 0, count: 0 };
    by.set(catOf(e.category), { amount: r2(cur.amount - e.amount), count: cur.count + 1 });
  }
  return by;
}

/** Account spending of one month by category (refunds netted), against its average in up to 6 earlier months. */
export function accountRanking(months: AccountMonth[], ref: string) {
  const sorted = [...months].sort((a, b) => a.ref.localeCompare(b.ref));
  const m = sorted.find((x) => x.ref === ref)!;
  // A category that only got money back this month (a family reimbursement) has nothing to rank.
  const cur = new Map([...accountSpend(m)].filter(([, v]) => v.amount > 0));
  const total = [...cur.values()].reduce((t, v) => t + v.amount, 0);
  const prev = sorted.filter((x) => x.ref < ref).slice(-HISTORY).map(accountSpend);
  return [...cur]
    .map(([category, { amount, count }]) => {
      const seen = prev.some((p) => p.has(category));
      const average = seen ? r2(prev.reduce((t, p) => t + (p.get(category)?.amount ?? 0), 0) / prev.length) : null;
      return { category, amount, share: total ? amount / total : 0, average, delta: average === null ? null : r2(amount - average), count };
    })
    .sort((a, b) => b.amount - a.amount);
}

/** Card and account spending of the same month, by category, biggest total first. */
export function combinedSpending(s: FinanceStatement | undefined, m: AccountMonth | undefined): { category: string; card: number; account: number; total: number }[] {
  const by = new Map<string, { card: number; account: number }>();
  for (const e of s ? spend(s) : []) {
    const k = catOf(e.category);
    const cur = by.get(k) ?? { card: 0, account: 0 };
    by.set(k, { ...cur, card: r2(cur.card + e.amount) });
  }
  for (const [k, v] of m ? accountSpend(m) : []) {
    const cur = by.get(k) ?? { card: 0, account: 0 };
    by.set(k, { ...cur, account: r2(cur.account + v.amount) });
  }
  return [...by].map(([category, v]) => ({ category, ...v, total: r2(v.card + v.account) })).sort((a, b) => b.total - a.total);
}

/**
 * Every spending category (card + account, all time) by total, biggest first; ties by name so the order never
 * changes between renders. The colour of a category comes from its position here, in every tab.
 */
export function spendingOrder(statements: FinanceStatement[], months: AccountMonth[]): string[] {
  const by = new Map<string, number>();
  for (const s of statements) for (const e of spend(s)) by.set(catOf(e.category), (by.get(catOf(e.category)) ?? 0) + e.amount);
  for (const m of months) for (const [k, v] of accountSpend(m)) by.set(k, (by.get(k) ?? 0) + v.amount);
  return [...by]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
    .map(([c]) => c);
}
