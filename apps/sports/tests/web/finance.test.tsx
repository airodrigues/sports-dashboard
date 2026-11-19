import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FinanceDTO, FinanceEntry } from '../../src/shared/finance/types';
import { FinanceImport } from '../../src/web/features/finance/FinanceImport';
import { FinanceView } from '../../src/web/features/finance/FinanceView';
import { formatBRLShort, niceStep } from '../../src/web/lib/ui-format';
import { FinancePage } from '../../src/web/routes/pages';

/** Synthetic data only. */
const CSV = [
  'tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio',
  'fatura;2026-01;2026-01-10;Cartão Exemplo;;;;;150.00;;',
  'resumo;2026-01;;saldo_financiado;;;;;0.00;;',
  'lancamento;2026-01;2025-12-20;PADARIA X;Padaria X;supermercado;Mercado;;40.00;;',
  'lancamento;2026-01;2025-10-05;LOJA Y 03/10;Loja Y;vestuário;Vestuário;03/10;100.00;;',
  'lancamento;2026-01;2025-12-28;SERVICO Z;Serviço Z;internacional;Assinaturas;;9.70;1.80;',
  'iof;2026-01;2026-01-03;Repasse de IOF;;;Taxas;;0.30;;',
  'investimento;;2026-01-05;Fundo Exemplo;;;;;1000.00;;',
  'rendimento;;2026-01-05;Fundo Exemplo;;;;;12.00;;2025-12-05',
].join('\n');

const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
const choose = (text: string, name = 'financeiro.csv') =>
  fireEvent.change(screen.getByLabelText('Escolher arquivo CSV'), { target: { files: [new File([text], name, { type: 'text/csv' })] } });
const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

afterEach(() => vi.unstubAllGlobals());

describe('FinanceImport', () => {
  it('previews each statement with its check and posts one statement per request, then the balances', async () => {
    const fetchMock = vi.fn((url: string) => ok(url.endsWith('/statements') ? { ref: '2026-01', entries: 4, replaced: false } : { saved: 2 }));
    vi.stubGlobal('fetch', fetchMock);
    wrap(<FinanceImport existingRefs={[]} />);
    choose(CSV);
    const row = await screen.findByText(/jan\/26/);
    expect(row.closest('li')).toHaveTextContent(/R\$\s?150,00 · 4 lançamentos · confere com o total/);
    expect(screen.getByText(/2 saldos de investimento/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 fatura' }));
    expect(await screen.findByText('Importada 1 fatura e 2 saldos.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/finance/statements', '/api/finance/balances']);
  });

  it('says when a statement will replace one already imported, and when the numbers do not add up', async () => {
    vi.stubGlobal('fetch', vi.fn());
    wrap(<FinanceImport existingRefs={['2026-01']} />);
    choose(CSV.replace(';150.00;', ';155.00;'));
    const row = (await screen.findByText(/jan\/26/)).closest('li')!;
    expect(row).toHaveTextContent('substitui a importada');
    expect(row).toHaveTextContent(/não confere: soma R\$\s?150,00/);
  });

  it('lists line errors and does not allow importing', async () => {
    vi.stubGlobal('fetch', vi.fn());
    wrap(<FinanceImport existingRefs={[]} />);
    choose(CSV.replace('PADARIA X;Padaria X;supermercado;Mercado;;40.00', 'PADARIA X;Padaria X;supermercado;Mercado;;abc'));
    expect(await screen.findByText('Linha 4: valor inválido "abc".')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar/ })).toBeDisabled();
  });

  it('tells a refused statement apart from a connection failure', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{"error":"invalid"}', { status: 400 }))));
    wrap(<FinanceImport existingRefs={[]} />);
    choose(CSV);
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 fatura' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('O servidor recusou a fatura jan/26'));
  });

  it('sends investment balances in groups of 40', async () => {
    const fetchMock = vi.fn((url: string) => ok(url.endsWith('/statements') ? { ref: '2026-01', entries: 4, replaced: false } : { saved: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    wrap(<FinanceImport existingRefs={[]} />);
    const extra = Array.from({ length: 43 }, (_, i) => `investimento;;2026-01-05;Conta ${i};;;;;10.00;;`).join('\n');
    choose(`${CSV}\n${extra}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 fatura' }));
    expect(await screen.findByText('Importada 1 fatura e 45 saldos.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/api/finance/statements', '/api/finance/balances', '/api/finance/balances']);
  });

  it('reads a CSV saved by Excel in Windows-1252', async () => {
    vi.stubGlobal('fetch', vi.fn());
    wrap(<FinanceImport existingRefs={[]} />);
    const bytes = Uint8Array.from([...CSV].map((ch) => ch.charCodeAt(0)));
    fireEvent.change(screen.getByLabelText('Escolher arquivo CSV'), { target: { files: [new File([bytes], 'financeiro.csv')] } });
    expect(await screen.findByText(/jan\/26/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('rejects a file that is not the financeiro CSV', async () => {
    vi.stubGlobal('fetch', vi.fn());
    wrap(<FinanceImport existingRefs={[]} />);
    choose('Data;Peso\n12:00 01/01/2026;70', 'Fitdays.csv');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('não parece ser o CSV do Financeiro'));
  });
});

const e = (category: string, amount: number, over: Partial<FinanceEntry> = {}): FinanceEntry => ({
  kind: 'purchase', date: '2026-01-05', description: category.toUpperCase(), merchant: over.merchant ?? category, segment: null, category, installmentN: null, installmentTotal: null, amount, amountUsd: null, ...over,
});
const statement = (ref: string, entries: FinanceEntry[], id: number) => ({
  id, importedAt: '2026-11-18T00:00:00Z', card: 'Cartão', ref, dueDate: `${ref}-10`, closingDate: `${ref}-03`,
  total: entries.reduce((t, x) => t + x.amount, 0), prevTotal: null, financed: 0, limitTotal: 10000, limitAvailable: 8000, nextInstallments: 100, otherInstallments: 300, entries,
});
const DTO: FinanceDTO = {
  statements: [
    statement('2026-01', [e('Mercado', 400), e('Restaurantes', 100)], 1),
    statement('2026-02', [e('Mercado', 500), e('Restaurantes', 300)], 2),
    statement('2026-03', [e('Mercado', 600, { merchant: 'Feira' }), e('Restaurantes', 50), e('Eletrônicos', 100, { merchant: 'Loja', installmentN: 2, installmentTotal: 4 })], 3),
  ],
  balances: [{ kind: 'balance', account: 'Fundo', date: '2026-03-01', startDate: null, amount: 1000 }],
};

describe('FinanceView', () => {
  it('opens on the latest statement with its total against the previous one and the average', () => {
    wrap(<FinanceView data={DTO} />);
    expect(screen.getByRole('heading', { name: /Fatura de março de 2026/ })).toBeInTheDocument();
    const kpi = screen.getByTestId('kpi-total');
    expect(kpi).toHaveTextContent(/R\$\s?750,00/);
    expect(kpi).toHaveTextContent(/−6% vs fevereiro/);
    expect(kpi).toHaveTextContent(/média R\$\s?650,00/);
  });

  it('switches month with the arrows', () => {
    wrap(<FinanceView data={DTO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fatura anterior' }));
    expect(screen.getByRole('heading', { name: /Fatura de fevereiro de 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próxima fatura' })).toBeEnabled();
  });

  it('opens a category to show its purchases in the month', () => {
    wrap(<FinanceView data={DTO} />);
    const ranking = screen.getByRole('region', { name: 'Gastos por categoria' });
    fireEvent.click(within(ranking).getByRole('button', { name: /Mercado/ }));
    expect(within(ranking).getByText('Feira')).toBeInTheDocument();
  });

  it('shows the 7 biggest categories and reveals the rest on request', () => {
    const cats = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    wrap(<FinanceView data={{ statements: [statement('2026-01', cats.map((c, i) => e(c, 100 - i)), 1)], balances: [] }} />);
    const ranking = screen.getByRole('region', { name: 'Gastos por categoria' });
    expect(within(ranking).queryByRole('button', { name: /^H/ })).not.toBeInTheDocument();
    fireEvent.click(within(ranking).getByRole('button', { name: 'Ver as outras 2 categorias' }));
    expect(within(ranking).getByRole('button', { name: /^I/ })).toBeInTheDocument();
  });

  it('headlines the amount to pay and explains when it differs from the spending', () => {
    const prepaid = { ...statement('2026-03', [e('Mercado', 750)], 3), total: 250, financed: -500 };
    wrap(<FinanceView data={{ statements: [prepaid], balances: [] }} />);
    const kpi = screen.getByTestId('kpi-total');
    expect(kpi).toHaveTextContent(/R\$\s?250,00/);
    expect(kpi).toHaveTextContent(/gastos de R\$\s?750,00/);
    expect(kpi).toHaveTextContent(/pagamento antecipado de R\$\s?500,00/);
  });

  it('deletes the open statement after confirming', async () => {
    const fetchMock = vi.fn(() => ok({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('confirm', vi.fn(() => true));
    wrap(<FinanceView data={DTO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir a fatura de mar/26' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])).toEqual(['/api/finance/statements/2026-03', expect.objectContaining({ method: 'DELETE' })]);
  });

  it('invites the first import when there is nothing yet', () => {
    wrap(<FinanceView data={{ statements: [], balances: [] }} />);
    expect(screen.getByText(/Nenhuma fatura importada ainda/)).toBeInTheDocument();
  });
});

describe('FinancePage', () => {
  it('keeps the import message on screen when the first import stops halfway', async () => {
    const two = `${CSV}\n${CSV.split('\n').slice(1, 4).join('\n').replace(/2026-01/g, '2026-02')}`.replace(/fatura;2026-02;2026-01-10;Cartão Exemplo;;;;;150.00/, 'fatura;2026-02;2026-02-10;Cartão Exemplo;;;;;40.00');
    let posts = 0;
    let stored: FinanceDTO = { statements: [], balances: [] };
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts++;
        if (posts === 2) return Promise.reject(new TypeError('offline'));
        stored = { statements: [statement('2026-01', [e('Mercado', 150)], 1)], balances: [] };
        return ok({ ref: '2026-01', entries: 1, replaced: false });
      }
      return ok(stored);
    }));
    wrap(<FinancePage />);
    await screen.findByLabelText('Escolher arquivo CSV');
    choose(two);
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 faturas' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Parou depois de 1 fatura importada'));
    await waitFor(() => expect(screen.getByRole('heading', { name: /Fatura de janeiro de 2026/ })).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Parou depois de 1 fatura importada');
  });
});

describe('chart axis', () => {
  it('picks a round step for any total and labels it exactly', () => {
    expect(niceStep(9000)).toBe(2500);
    expect(niceStep(60000)).toBe(20000);
    expect(niceStep(700)).toBe(200);
    expect(formatBRLShort(12500)).toBe('R$ 12,5 mil');
    expect(formatBRLShort(20000)).toBe('R$ 20 mil');
  });
});
