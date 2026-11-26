import { useSyncExternalStore } from 'react';
import { isInvestmentCategory } from '../../../shared/finance/cashflow';
import type { AccountEntry, FinanceDTO } from '../../../shared/finance/types';

export type FinanceVisibility = { hideIncome: boolean; hideInvestments: boolean };

const KEY = 'sports-finance-visibility';
const listeners = new Set<() => void>();
let sessionPreference: string | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function snapshot() {
  if (sessionPreference !== null) return sessionPreference;
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function save(visibility: FinanceVisibility) {
  const value = JSON.stringify(visibility);
  try {
    localStorage.setItem(KEY, value);
    sessionPreference = null;
  } catch {
    sessionPreference = value;
  }
  listeners.forEach((listener) => listener());
}

export function useFinanceVisibility() {
  const value = useSyncExternalStore(subscribe, snapshot);
  let saved: Partial<FinanceVisibility> | null = null;
  try {
    if (value) saved = JSON.parse(value);
  } catch {
    // Invalid stored preferences fall back to hiding both categories.
  }
  return [{ hideIncome: saved?.hideIncome !== false, hideInvestments: saved?.hideInvestments !== false }, save] as const;
}

function isInvestmentIncome(entry: AccountEntry) {
  return entry.nature === 'income' && (isInvestmentCategory(entry.category) || /^rendimentos?$/i.test(entry.category?.trim() ?? ''));
}

export function isInvestmentMovement(entry: AccountEntry) {
  return isInvestmentIncome(entry) || (entry.nature === 'transfer' && isInvestmentCategory(entry.category));
}

/** Summaries can still show salaries and other income while investment yields are hidden. */
export function withoutInvestmentIncome(data: FinanceDTO): FinanceDTO {
  if (!data.accountMonths.some((month) => month.entries.some(isInvestmentIncome))) return data;
  return {
    ...data,
    accountMonths: data.accountMonths.map((month) => ({
      ...month,
      entries: month.entries.filter((entry) => !isInvestmentIncome(entry)),
    })),
  };
}
