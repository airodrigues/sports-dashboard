/** Categories Claude assigns when converting the invoice prints ("financeiro v1"). Others are kept as written. */
export const FINANCE_CATEGORIES = [
  'Mercado',
  'Restaurantes',
  'Saúde',
  'Transporte',
  'Esporte',
  'Educação',
  'Vestuário',
  'Compras online',
  'Eletrônicos',
  'Casa',
  'Contas',
  'Assinaturas',
  'Lazer',
  'Viagem',
  'Serviços',
  'Outros',
  'Taxas',
] as const;

export type FinanceEntryKind = 'purchase' | 'iof' | 'payment';

export type FinanceEntry = {
  kind: FinanceEntryKind;
  /** Purchase date (original purchase for installments), ISO. */
  date: string;
  description: string;
  merchant: string | null;
  segment: string | null;
  category: string | null;
  installmentN: number | null;
  installmentTotal: number | null;
  /** R$; negative for refunds. */
  amount: number;
  amountUsd: number | null;
};

export type FinanceStatement = {
  card: string;
  /** YYYY-MM of the due date. */
  ref: string;
  dueDate: string;
  closingDate: string | null;
  total: number;
  prevTotal: number | null;
  financed: number | null;
  limitTotal: number | null;
  limitAvailable: number | null;
  nextInstallments: number | null;
  otherInstallments: number | null;
  entries: FinanceEntry[];
};

export type FinanceBalance = { kind: 'balance' | 'yield'; account: string; date: string; startDate: string | null; amount: number };

/** How a checking-account movement counts: income, spending, or money moving between own places (never counted). */
export type AccountNature = 'income' | 'expense' | 'transfer';

export type AccountEntry = {
  date: string;
  /** The statement's own type (PIX ENVIADO, RESGATE…). */
  kind: string;
  description: string;
  merchant: string | null;
  category: string | null;
  nature: AccountNature;
  /** Signed: + in, − out. */
  amount: number;
};

/** All checking-account movements of one calendar month (YYYY-MM); re-importing a month replaces it. */
export type AccountMonth = { ref: string; entries: AccountEntry[] };

export type FinanceImport = { statements: FinanceStatement[]; balances: FinanceBalance[]; accountMonths: AccountMonth[] };

export type FinanceDTO = {
  statements: (FinanceStatement & { id: number; importedAt: string })[];
  balances: FinanceBalance[];
  accountMonths: AccountMonth[];
  /** Total credit limit set by the owner (all cards and the account), or null when not set. */
  limitTotal: number | null;
};
