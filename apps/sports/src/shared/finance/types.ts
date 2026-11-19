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

export type FinanceImport = { statements: FinanceStatement[]; balances: FinanceBalance[] };

export type FinanceDTO = { statements: (FinanceStatement & { id: number; importedAt: string })[]; balances: FinanceBalance[] };
