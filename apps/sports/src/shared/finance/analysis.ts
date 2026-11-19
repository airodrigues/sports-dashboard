import type { FinanceEntry, FinanceStatement } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => r2(xs.reduce((t, x) => t + x, 0));
/** The fold for the smaller categories (never "Outros", which is a category of its own). */
export const FOLD = 'Demais';
const NO_CATEGORY = 'Outros';
/** Months before the selected one used for "average" comparisons. */
const HISTORY = 6;
/** Fixed charges: coefficient of variation of the monthly value at most this. */
const STABLE_CV = 0.1;

export function addMonths(ref: string, k: number): string {
  const [y, m] = ref.split('-').map(Number) as [number, number];
  const t = y * 12 + (m - 1) + k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/** What the statement charges: purchases (refunds negative) and IOF; never the payment of the previous one. */
export const spend = (s: FinanceStatement) => s.entries.filter((e) => e.kind !== 'payment');
const catOf = (e: FinanceEntry) => e.category || NO_CATEGORY;
const merchantOf = (e: FinanceEntry) => e.merchant || e.description;
const isOldInstallment = (e: FinanceEntry) => e.kind === 'purchase' && (e.installmentN ?? 0) >= 2;
const sortRefs = (ss: FinanceStatement[]) => [...ss].sort((a, b) => a.ref.localeCompare(b.ref));
const statementTotal = (s: FinanceStatement) => sum(spend(s).map((e) => e.amount));

function byCategory(s: FinanceStatement): Map<string, { amount: number; count: number }> {
  const m = new Map<string, { amount: number; count: number }>();
  for (const e of spend(s)) {
    const cur = m.get(catOf(e)) ?? { amount: 0, count: 0 };
    m.set(catOf(e), { amount: r2(cur.amount + e.amount), count: cur.count + 1 });
  }
  return m;
}

const before = (ss: FinanceStatement[], ref: string) => sortRefs(ss).filter((s) => s.ref < ref).slice(-HISTORY);

export type MonthSummary = { ref: string; total: number; previous: number | null; average: number | null; newPurchases: number; installments: number; refunds: number; iof: number };

/** The selected statement: its charges, the previous one, the average of up to 6 before it, and how the total splits. */
export function monthSummary(ss: FinanceStatement[], ref: string): MonthSummary {
  const s = ss.find((x) => x.ref === ref)!;
  const prev = before(ss, ref);
  const items = spend(s);
  return {
    ref,
    total: statementTotal(s),
    previous: prev.length ? statementTotal(prev.at(-1)!) : null,
    average: prev.length ? r2(prev.reduce((t, p) => t + statementTotal(p), 0) / prev.length) : null,
    newPurchases: sum(items.filter((e) => e.kind === 'purchase' && e.amount > 0 && !isOldInstallment(e)).map((e) => e.amount)),
    installments: sum(items.filter((e) => isOldInstallment(e) && e.amount > 0).map((e) => e.amount)),
    refunds: sum(items.filter((e) => e.kind === 'purchase' && e.amount < 0).map((e) => e.amount)),
    iof: sum(items.filter((e) => e.kind === 'iof').map((e) => e.amount)),
  };
}

export type CategoryRow = { category: string; amount: number; share: number; average: number | null; delta: number | null; count: number };

/** Categories of the selected statement, biggest first, against their average in the up-to-6 statements before it. */
export function categoryRanking(ss: FinanceStatement[], ref: string): CategoryRow[] {
  const s = ss.find((x) => x.ref === ref)!;
  const total = statementTotal(s);
  const prev = before(ss, ref).map(byCategory);
  return [...byCategory(s)]
    .map(([category, { amount, count }]) => {
      const seen = prev.some((p) => p.has(category));
      const average = seen ? r2(prev.reduce((t, p) => t + (p.get(category)?.amount ?? 0), 0) / prev.length) : null;
      return { category, amount, share: total ? amount / total : 0, average, delta: average === null ? null : r2(amount - average), count };
    })
    .sort((a, b) => b.amount - a.amount);
}

/** Every statement stacked by the `top` biggest categories overall; the rest goes to "Demais". */
export function monthlySeries(ss: FinanceStatement[], top = 6): { categories: string[]; months: { ref: string; total: number; parts: Record<string, number> }[] } {
  const sorted = sortRefs(ss);
  const overall = new Map<string, number>();
  for (const s of sorted) for (const [c, v] of byCategory(s)) overall.set(c, (overall.get(c) ?? 0) + v.amount);
  const main = [...overall].sort((a, b) => b[1] - a[1]).slice(0, top).map(([c]) => c);
  const categories = overall.size > main.length ? [...main, FOLD] : main;
  const months = sorted.map((s) => {
    const parts: Record<string, number> = Object.fromEntries(categories.map((c) => [c, 0]));
    for (const [c, v] of byCategory(s)) {
      const k = main.includes(c) ? c : FOLD;
      parts[k] = r2(parts[k]! + v.amount);
    }
    return { ref: s.ref, total: statementTotal(s), parts };
  });
  return { categories, months };
}

export type ActiveInstallment = { merchant: string; category: string; n: number; m: number; amount: number; remaining: number; endsRef: string };

/** Installments in this statement that still have parcels to come. */
export function activeInstallments(s: FinanceStatement): ActiveInstallment[] {
  return s.entries
    .filter((e) => e.kind === 'purchase' && e.installmentN !== null && e.installmentTotal !== null && e.installmentN < e.installmentTotal)
    .map((e) => ({ merchant: merchantOf(e), category: catOf(e), n: e.installmentN!, m: e.installmentTotal!, amount: e.amount, remaining: e.installmentTotal! - e.installmentN!, endsRef: addMonths(s.ref, e.installmentTotal! - e.installmentN!) }))
    .sort((a, b) => b.remaining * b.amount - a.remaining * a.amount);
}

/** Installments already committed for each of the next `months` statements (new purchases not included). */
export function installmentProjection(s: FinanceStatement, months = 12): { ref: string; amount: number }[] {
  const act = activeInstallments(s);
  return Array.from({ length: months }, (_, i) => ({ ref: addMonths(s.ref, i + 1), amount: sum(act.filter((a) => a.remaining >= i + 1).map((a) => a.amount)) }));
}

export type PaidInstallment = {
  merchant: string;
  category: string;
  /** Parcels paid so far, from the statement's own counter (covers parcels older than the imported data). */
  n: number;
  m: number;
  /** Latest parcel amount. */
  amount: number;
  /** Parcels seen in the imported statements at their real amount, plus the older ones at the latest amount. */
  paid: number;
  /** The whole purchase: paid plus the parcels still to come. */
  total: number;
  finished: boolean;
  /** Statement where it last appeared. */
  lastRef: string;
  /** Has a parcel in the picked statement: the same purchases "Parcelamentos" shows, seen from the past. */
  current: boolean;
};

/** Statements looked back at by paidInstallments. */
const LOOKBACK = 12;

/**
 * The mirror of activeInstallments: each installment purchase seen in the last 12 statements up to `ref` (one row per
 * purchase: merchant, purchase date and number of parcels), how many parcels were paid and how much, finished or not.
 * One-off purchases never appear. `current` ones (still running after `ref`, the same as activeInstallments, in its
 * order) come first; `totalPaid` and `perMonth` (parcels paid in each statement) count only them.
 */
export function paidInstallments(ss: FinanceStatement[], ref: string): { items: PaidInstallment[]; totalPaid: number; perMonth: { ref: string; amount: number }[] } {
  const window = sortRefs(ss).filter((s) => s.ref <= ref).slice(-LOOKBACK);
  const keyOf = (e: FinanceEntry) => `${e.description}|${merchantOf(e)}|${e.date}|${e.installmentTotal}`;
  const parcelsOf = (s: FinanceStatement) => s.entries.filter((e) => e.kind === 'purchase' && e.installmentN !== null && e.installmentTotal !== null && e.amount > 0);
  const by = new Map<string, { merchant: string; category: string; n: number; m: number; amount: number; seen: number; seenSum: number; lastRef: string }>();
  for (const s of window) {
    for (const e of parcelsOf(s)) {
      const k = keyOf(e);
      const cur = by.get(k) ?? { merchant: merchantOf(e), category: catOf(e), n: 0, m: e.installmentTotal!, amount: e.amount, seen: 0, seenSum: 0, lastRef: s.ref };
      by.set(k, { ...cur, n: Math.max(cur.n, e.installmentN!), amount: e.amount, seen: cur.seen + 1, seenSum: r2(cur.seenSum + e.amount), lastRef: s.ref });
    }
  }
  const all = [...by].map(([key, { seen, seenSum, ...x }]) => {
    const paid = r2(seenSum + Math.max(0, x.n - seen) * x.amount);
    const finished = x.n >= x.m;
    // "current" = still running after the picked statement: exactly the purchases activeInstallments lists.
    const current = x.lastRef === ref && !finished;
    const { merchant, category, n, m, amount, lastRef } = x;
    return { key, item: { merchant, category, n, m, amount, paid, total: r2(paid + (m - n) * amount), finished, lastRef, current } };
  });
  // Same order as activeInstallments (biggest amount still to pay first), so the rows line up with the tile above.
  const rank = (i: PaidInstallment) => (i.m - i.n) * i.amount;
  all.sort((a, b) => Number(b.item.current) - Number(a.item.current) || (a.item.current ? rank(b.item) - rank(a.item) : b.item.lastRef.localeCompare(a.item.lastRef) || b.item.paid - a.item.paid));
  const currentKeys = new Set(all.filter((x) => x.item.current).map((x) => x.key));
  const perMonth = window.map((s) => ({ ref: s.ref, amount: sum(parcelsOf(s).filter((e) => currentKeys.has(keyOf(e))).map((e) => e.amount)) }));
  const items = all.map((x) => x.item);
  return { items, totalPaid: sum(items.filter((i) => i.current).map((i) => i.paid)), perMonth };
}

export type RecurringCharge = { merchant: string; category: string; months: number; average: number; last: number };

const median = (xs: number[]) => {
  const v = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
};

/**
 * Same merchant in 3+ statements, each charge close to the others (subscriptions, bills, a monthly course),
 * and still active: charged in one of the last two statements. `average` is the median per statement, so a weekly
 * charge counts four times a month and two charges landing in one statement (a shifted closing date) do not inflate it.
 * Installments never count.
 */
export function recurringCharges(ss: FinanceStatement[]): RecurringCharge[] {
  const sorted = sortRefs(ss);
  const recentRefs = new Set(sorted.slice(-2).map((s) => s.ref));
  const per = new Map<string, { category: string; byRef: Map<string, number>; values: number[] }>();
  for (const s of sorted) {
    for (const e of spend(s)) {
      if (e.kind !== 'purchase' || e.installmentN !== null || e.amount <= 0) continue;
      const k = merchantOf(e);
      const cur = per.get(k) ?? { category: catOf(e), byRef: new Map<string, number>(), values: [] };
      cur.byRef.set(s.ref, r2((cur.byRef.get(s.ref) ?? 0) + e.amount));
      cur.values.push(e.amount);
      per.set(k, cur);
    }
  }
  const out: RecurringCharge[] = [];
  for (const [merchant, { category, byRef, values }] of per) {
    if (byRef.size < 3 || ![...byRef.keys()].some((r) => recentRefs.has(r))) continue;
    const mean = values.reduce((t, v) => t + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((t, v) => t + (v - mean) ** 2, 0) / values.length);
    if (sd / mean > STABLE_CV) continue;
    out.push({ merchant, category, months: byRef.size, average: r2(median([...byRef.values()])), last: values.at(-1)! });
  }
  return out.sort((a, b) => b.average - a.average);
}

/** Where the money went, by merchant, over the statements given. */
export function topMerchants(ss: FinanceStatement[], n = 10): { merchant: string; category: string; total: number; count: number }[] {
  const m = new Map<string, { category: string; total: number; count: number }>();
  for (const s of ss)
    for (const e of spend(s)) {
      if (e.kind !== 'purchase') continue;
      const k = merchantOf(e);
      const cur = m.get(k) ?? { category: catOf(e), total: 0, count: 0 };
      m.set(k, { category: cur.category, total: r2(cur.total + e.amount), count: cur.count + (e.amount > 0 ? 1 : 0) });
    }
  return [...m].map(([merchant, v]) => ({ merchant, ...v })).sort((a, b) => b.total - a.total).slice(0, n);
}

/** Limit used at each closing, when the statement has both numbers. */
export function limitSeries(ss: FinanceStatement[]): { ref: string; used: number; total: number; pct: number }[] {
  return sortRefs(ss)
    .filter((s) => s.limitTotal !== null && s.limitAvailable !== null && s.limitTotal > 0)
    .map((s) => {
      const used = r2(s.limitTotal! - s.limitAvailable!);
      return { ref: s.ref, used, total: s.limitTotal!, pct: Math.round((used / s.limitTotal!) * 1000) / 1000 };
    });
}

/** International purchases (those with a US$ value) and the IOF charged on them. */
export function internationalSummary(ss: FinanceStatement[]): { count: number; usd: number; brl: number; iof: number } {
  const all = ss.flatMap(spend);
  const intl = all.filter((e) => e.amountUsd !== null);
  return { count: intl.length, usd: sum(intl.map((e) => e.amountUsd!)), brl: sum(intl.map((e) => e.amount)), iof: sum(all.filter((e) => e.kind === 'iof').map((e) => e.amount)) };
}
