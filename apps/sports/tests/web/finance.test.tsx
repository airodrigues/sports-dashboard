import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FinanceDTO, FinanceEntry } from '../../src/shared/finance/types';
import { FinanceImport } from '../../src/web/features/finance/FinanceImport';
import { FinanceView } from '../../src/web/features/finance/FinanceView';
import { AccountView } from '../../src/web/features/finance/AccountView';
import { FinanceOverview } from '../../src/web/features/finance/FinanceOverview';
import { FinancePanorama } from '../../src/web/features/finance/FinancePanorama';
import { formatBRLShort, niceStep } from '../../src/web/lib/ui-format';
import { FinancePage, SettingsPage } from '../../src/web/routes/pages';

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
  accountMonths: [],
  limitTotal: null,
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
    wrap(<FinanceView data={{ statements: [statement('2026-01', cats.map((c, i) => e(c, 100 - i)), 1)], balances: [], accountMonths: [], limitTotal: null }} />);
    const ranking = screen.getByRole('region', { name: 'Gastos por categoria' });
    expect(within(ranking).queryByRole('button', { name: /^H/ })).not.toBeInTheDocument();
    fireEvent.click(within(ranking).getByRole('button', { name: 'Ver as outras 2 categorias' }));
    expect(within(ranking).getByRole('button', { name: /^I/ })).toBeInTheDocument();
  });

  it('headlines the amount to pay and explains when it differs from the spending', () => {
    const prepaid = { ...statement('2026-03', [e('Mercado', 750)], 3), total: 250, financed: -500 };
    wrap(<FinanceView data={{ statements: [prepaid], balances: [], accountMonths: [], limitTotal: null }} />);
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
    wrap(<FinanceView data={{ statements: [], balances: [], accountMonths: [], limitTotal: null }} />);
    expect(screen.getByText(/Nenhuma fatura importada ainda/)).toBeInTheDocument();
  });
});

describe('FinancePage', () => {
  it('keeps the import message on screen when the first import stops halfway', async () => {
    const two = `${CSV}\n${CSV.split('\n').slice(1, 4).join('\n').replace(/2026-01/g, '2026-02')}`.replace(/fatura;2026-02;2026-01-10;Cartão Exemplo;;;;;150.00/, 'fatura;2026-02;2026-02-10;Cartão Exemplo;;;;;40.00');
    let posts = 0;
    let stored: FinanceDTO = { statements: [], balances: [], accountMonths: [], limitTotal: null };
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts++;
        if (posts === 2) return Promise.reject(new TypeError('offline'));
        stored = { statements: [statement('2026-01', [e('Mercado', 150)], 1)], balances: [], accountMonths: [], limitTotal: null };
        return ok({ ref: '2026-01', entries: 1, replaced: false });
      }
      return ok(stored);
    }));
    wrap(<FinancePage />);
    await screen.findByLabelText('Escolher arquivo CSV');
    choose(two);
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 faturas' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Parou depois de 1 fatura importada'));
    await waitFor(() => expect(screen.getByRole('heading', { name: /Resumo de janeiro de 2026/ })).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Parou depois de 1 fatura importada');
  });
});

const ACCOUNT_CSV = [
  'tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio;natureza',
  'conta;2026-03;2026-03-20;EMPRESA X;Salário X;PIX RECEBIDO;Salário;;5000.00;;;receita',
  'conta;2026-03;2026-03-21;FATURA PAGA;Fatura;PAGAMENTO DE FATURA;Cartão de crédito;;-750.00;;;movimentacao',
  'conta;2026-03;2026-03-21;APLICACAO;Aplicação;APLICAÇÃO;Investimentos;;-3000.00;;;movimentacao',
  'conta;2026-03;2026-03-22;FULANO;Ajuda moradia;PIX ENVIADO;Moradia;;-700.00;;;gasto',
  'conta;2026-03;2026-03-23;BARBEIRO;Barbeiro;PIX ENVIADO;Serviços;;-40.00;;;gasto',
].join('\n');

describe('checking account import', () => {
  it('previews each account month and posts one month per request', async () => {
    const fetchMock = vi.fn(() => ok({ ref: '2026-03', entries: 5, replaced: false }));
    vi.stubGlobal('fetch', fetchMock);
    wrap(<FinanceImport existingRefs={[]} />);
    choose(ACCOUNT_CSV);
    const row = (await screen.findByText(/conta mar\/26/)).closest('li')!;
    expect(row).toHaveTextContent(/5 movimentos · entradas R\$\s?5\.000,00 · saídas R\$\s?4\.490,00/);
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 mês da conta' }));
    expect(await screen.findByText('Importado 1 mês da conta.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual(['/api/finance/account']);
  });
});

const account = { ref: '2026-03', entries: [
  { date: '2026-03-20', kind: 'PIX RECEBIDO', description: 'EMPRESA X', merchant: 'Salário X', category: 'Salário', nature: 'income' as const, amount: 5000 },
  { date: '2026-03-21', kind: 'PAGAMENTO DE FATURA', description: 'FATURA PAGA', merchant: 'Fatura', category: 'Cartão de crédito', nature: 'transfer' as const, amount: -750 },
  { date: '2026-03-21', kind: 'APLICAÇÃO', description: 'APLICACAO', merchant: 'Aplicação', category: 'Investimentos', nature: 'transfer' as const, amount: -3000 },
  { date: '2026-03-22', kind: 'PIX ENVIADO', description: 'FULANO', merchant: 'Ajuda moradia', category: 'Moradia', nature: 'expense' as const, amount: -700 },
  { date: '2026-03-23', kind: 'PIX ENVIADO', description: 'BARBEIRO', merchant: 'Barbeiro', category: 'Serviços', nature: 'expense' as const, amount: -40 },
] };
const FULL: FinanceDTO = { ...DTO, accountMonths: [account], limitTotal: 20000 };

describe('Financeiro visibility', () => {
  const data: FinanceDTO = {
    ...FULL,
    accountMonths: [{ ...account, entries: [
      ...account.entries,
      { date: '2026-03-24', kind: 'CRÉDITO', description: 'Rendimento X', merchant: null, category: 'Rendimentos', nature: 'income', amount: 50 },
      { date: '2026-03-25', kind: 'RESGATE', description: 'Resgate X', merchant: null, category: 'investimento', nature: 'transfer', amount: 400 },
    ] }],
  };

  function mockFinanceAndSettings() {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url === '/api/settings') return ok({ cityName: 'Cidade Exemplo' });
      if (url === '/api/overview') return ok({ sync: { streams: [] } });
      if (url === '/api/auth/passkeys') return ok([]);
      return ok(data);
    }));
  }

  it('starts hidden in the overview, account and panorama, while showing spending', async () => {
    mockFinanceAndSettings();
    wrap(<FinancePage />);
    expect(await screen.findByTestId('kpi-spending')).toHaveTextContent(/1\.490,00/);
    for (const id of ['kpi-income', 'kpi-surplus', 'kpi-invested']) expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Gastos por mês/ })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Receitas e gastos por mês/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Conta' }));
    const table = screen.getByRole('table');
    for (const label of ['Salário X', 'Rendimento X', 'Aplicação', 'Resgate X']) expect(within(table).queryByText(label)).not.toBeInTheDocument();
    expect(within(table).getByText('Ajuda moradia')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Receitas do mês' })).not.toBeInTheDocument();
    expect(screen.getByText(/3 movimentos · entradas exibidas/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Panorama' }));
    expect(screen.getByTestId('pano-spending')).toBeInTheDocument();
    for (const id of ['pano-income', 'pano-surplus', 'pano-invested']) expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sobra mês a mês' })).not.toBeInTheDocument();
    expect(screen.queryByText('Maior sobra')).not.toBeInTheDocument();
  });

  it('saves the checkboxes independently and reopens with the saved choice', async () => {
    mockFinanceAndSettings();
    const settings = wrap(<SettingsPage />);
    const hideIncome = await screen.findByRole('checkbox', { name: 'Esconder receitas' });
    const hideInvestments = screen.getByRole('checkbox', { name: 'Esconder investimentos' });
    expect(hideIncome).toBeChecked();
    expect(hideInvestments).toBeChecked();
    fireEvent.click(hideIncome);
    settings.unmount();

    const finance = wrap(<FinancePage />);
    expect(await screen.findByTestId('kpi-income')).toHaveTextContent(/5\.000,00/);
    expect(screen.getByTestId('kpi-income')).not.toHaveTextContent(/5\.050,00|rendimentos/i);
    expect(screen.queryByTestId('kpi-invested')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Conta' }));
    expect(within(screen.getByRole('table')).getByText('Salário X')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryByText('Rendimento X')).not.toBeInTheDocument();
    finance.unmount();

    const reopened = wrap(<SettingsPage />);
    const savedIncome = await screen.findByRole('checkbox', { name: 'Esconder receitas' });
    const savedInvestments = screen.getByRole('checkbox', { name: 'Esconder investimentos' });
    expect(savedIncome).not.toBeChecked();
    expect(savedInvestments).toBeChecked();
    fireEvent.click(savedIncome);
    fireEvent.click(savedInvestments);
    reopened.unmount();

    wrap(<FinancePage />);
    expect(await screen.findByTestId('kpi-invested')).toBeInTheDocument();
    expect(screen.queryByTestId('kpi-income')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Conta' }));
    expect(within(screen.getByRole('table')).getByText('Resgate X')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryByText('Salário X')).not.toBeInTheDocument();
  });
});

describe('FinanceOverview', () => {
  it('nets the month: income, card bill plus account spending, surplus and savings rate', () => {
    wrap(<FinanceOverview data={FULL} />);
    expect(screen.getByRole('heading', { name: /março de 2026/ })).toBeInTheDocument();
    expect(screen.getByTestId('kpi-income')).toHaveTextContent(/R\$\s?5\.000,00/);
    expect(screen.getByTestId('kpi-spending')).toHaveTextContent(/R\$\s?1\.490,00/);
    expect(screen.getByTestId('kpi-spending')).toHaveTextContent(/cartão R\$\s?750,00 · conta R\$\s?740,00/);
    expect(screen.getByTestId('kpi-surplus')).toHaveTextContent(/R\$\s?3\.510,00/);
    expect(screen.getByTestId('kpi-surplus')).toHaveTextContent(/70% da receita/);
    const inv = screen.getByTestId('kpi-invested');
    expect(inv).toHaveTextContent(/Investimentos/);
    expect(inv).toHaveTextContent(/R\$\s?1\.000/);
    expect(inv).toHaveTextContent(/aplicados no mês R\$\s?3\.000,00/);
  });
});

describe('FinanceOverview default month', () => {
  afterEach(() => vi.useRealTimers());
  it('opens on the last complete month when the latest one is still in progress', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-10T12:00:00'));
    const future = statement('2026-04', [e('Mercado', 10)], 9);
    wrap(<FinanceOverview data={{ ...FULL, accountMonths: [{ ...account, ref: '2026-02', entries: account.entries.map((x) => ({ ...x, date: x.date.replace('2026-03', '2026-02') })) }, account], statements: [...FULL.statements, future] }} />);
    expect(screen.getByRole('heading', { name: /Resumo de fevereiro de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(screen.getByText(/mês em andamento/)).toBeInTheDocument();
  });
});

describe('AccountView', () => {
  it('ranks account spending by category and lists the movements with their nature', () => {
    wrap(<AccountView months={[account]} />);
    const ranking = screen.getByRole('region', { name: 'Gastos da conta por categoria' });
    expect(within(ranking).getAllByRole('button').map((b) => b.textContent?.split('R$')[0])).toEqual([expect.stringMatching(/^Moradia/), expect.stringMatching(/^Serviços/)]);
    const table = screen.getByRole('table');
    expect(within(table).getByText('Salário X').closest('tr')).toHaveTextContent('receita');
    expect(within(table).getByText('Aplicação').closest('tr')).toHaveTextContent('movimentação');
  });
});

describe('limit', () => {
  it('measures usage against the total limit set by the owner and lets it be adjusted', async () => {
    const fetchMock = vi.fn(() => ok({ limitTotal: 25000 }));
    vi.stubGlobal('fetch', fetchMock);
    wrap(<FinanceView data={FULL} />);
    const tile = screen.getByRole('region', { name: 'Uso do limite' });
    expect(tile).toHaveTextContent(/Limite usado informado na fatura: R\$\s?2\.000, de R\$\s?20\.000 de limite total/);
    fireEvent.click(within(tile).getByRole('button', { name: 'Ajustar limite total' }));
    fireEvent.change(within(tile).getByLabelText('Limite total (R$)'), { target: { value: '25.000,00' } });
    fireEvent.click(within(tile).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method, JSON.parse(String(init.body))]).toEqual(['/api/finance/limit', 'PUT', { limitTotal: 25000 }]);
  });
});

describe('FinancePage tabs', () => {
  it('opens on the overview and switches to the card and the account', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok(FULL)));
    wrap(<FinancePage />);
    expect(await screen.findByRole('heading', { name: /Resumo de março de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Cartão' }));
    expect(screen.getByRole('heading', { name: /Fatura de março de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Conta' }));
    expect(screen.getByRole('heading', { name: /Conta corrente de março de 2026/ })).toBeInTheDocument();
  });
});

describe('FinancePage with data cached by the previous version', () => {
  it('renders when the response has no account months or limit yet', async () => {
    const { accountMonths: _a, limitTotal: _l, ...old } = DTO;
    vi.stubGlobal('fetch', vi.fn(() => ok(old)));
    wrap(<FinancePage />);
    expect(await screen.findByRole('heading', { name: /Resumo de março de 2026/ })).toBeInTheDocument();
  });
});

describe('review fixes (phase 2)', () => {
  it('shows no surplus for a month that lacks the account statement, and says so', () => {
    wrap(<FinanceOverview data={{ ...DTO, accountMonths: [], limitTotal: null }} />);
    const kpi = screen.getByTestId('kpi-surplus');
    expect(kpi).toHaveTextContent('—');
    expect(kpi).toHaveTextContent('falta o extrato da conta');
  });

  it('keeps a limit usage above 100% inside the chart', () => {
    const over = { ...DTO, limitTotal: 1000 };
    const { container } = wrap(<FinanceView data={over} />);
    const tile = within(screen.getByRole('region', { name: 'Uso do limite' }));
    expect(tile.getByText(/200% no último fechamento/)).toBeInTheDocument();
    const ys = [...container.querySelectorAll('section[aria-label="Uso do limite"] circle')].map((c) => Number(c.getAttribute('cy')));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });

  it('reports account months already saved when an account-only import stops halfway', async () => {
    const two = `${ACCOUNT_CSV}\n${ACCOUNT_CSV.split('\n').slice(1).map((l) => l.replace(/2026-03/g, '2026-04')).join('\n')}`;
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(() => (++n === 2 ? Promise.reject(new TypeError('offline')) : ok({ ref: '2026-03', entries: 5, replaced: false }))));
    wrap(<FinanceImport existingRefs={[]} />);
    choose(two);
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 2 meses da conta' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Parou depois de 1 mês da conta importado'));
  });
});

describe('investments live in the overview', () => {
  it('no longer shows the investments tile in the card tab', () => {
    wrap(<FinanceView data={FULL} />);
    expect(screen.queryByRole('heading', { name: 'Investimentos' })).not.toBeInTheDocument();
  });
});

describe('FinancePanorama', () => {
  it('sums the finished months that have both sources and says which months were left out', () => {
    wrap(<FinancePanorama data={FULL} currentRef="2026-11" />);
    expect(screen.getByText(/Base: 1 mês completo \(mar\/26\)/)).toBeInTheDocument();
    expect(screen.getByText(/Fora do cálculo: jan\/26, fev\/26/)).toBeInTheDocument();
    expect(screen.getByTestId('pano-income')).toHaveTextContent(/R\$\s?5\.000,00/);
    expect(screen.getByTestId('pano-spending')).toHaveTextContent(/R\$\s?1\.490,00/);
    expect(screen.getByTestId('pano-surplus')).toHaveTextContent(/70% da receita/);
    expect(within(screen.getByRole('region', { name: 'Gastos por categoria no período' })).getByText('Moradia')).toBeInTheDocument();
  });

  it('explains what is missing when no month is complete yet', () => {
    wrap(<FinancePanorama data={DTO} currentRef="2026-11" />);
    expect(screen.getByText(/Nenhum mês completo ainda/)).toBeInTheDocument();
  });

  it('is reachable from the Financeiro tabs', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok(FULL)));
    wrap(<FinancePage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Panorama' }));
    expect(screen.getByRole('heading', { name: /Panorama de todo o período/ })).toBeInTheDocument();
  });
});

describe('category colours', () => {
  it('gives each category the same colour in every tab', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok(FULL)));
    wrap(<FinancePage />);
    await screen.findByRole('heading', { name: /Resumo de/ });
    const seen: Record<string, Set<string>> = {};
    const collect = () => {
      for (const el of document.querySelectorAll('[data-cat]')) {
        const cat = el.getAttribute('data-cat')!;
        const color = el.getAttribute('fill') || (el as HTMLElement).style.background || (el as HTMLElement).style.backgroundColor;
        (seen[cat] ??= new Set()).add(color);
      }
    };
    collect();
    for (const tab of ['Cartão', 'Conta', 'Panorama']) {
      fireEvent.click(screen.getByRole('radio', { name: tab }));
      collect();
    }
    expect(seen['Mercado']).toEqual(new Set(['var(--color-cat1)']));
    expect(seen['Moradia']).toEqual(new Set(['var(--color-cat2)']));
    expect(seen['Serviços']).toEqual(new Set(['var(--color-cat5)']));
  });

  it('uses category colours only for categories', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok(FULL)));
    wrap(<FinancePage />);
    await screen.findByRole('heading', { name: /Resumo de/ });
    const offenders: string[] = [];
    const check = () => {
      for (const el of document.querySelectorAll('*')) {
        const color = `${el.getAttribute('fill') ?? ''} ${el.getAttribute('stroke') ?? ''} ${(el as HTMLElement).style?.background ?? ''}`;
        if (color.includes('--color-cat') && !el.closest('[data-cat]')) offenders.push(`${el.tagName} ${color.trim()}`);
      }
    };
    check();
    for (const tab of ['Cartão', 'Conta', 'Panorama']) {
      fireEvent.click(screen.getByRole('radio', { name: tab }));
      check();
    }
    expect(offenders).toEqual([]);
  });
});

describe('Parcelas já pagas', () => {
  it('replaces the merchants tile: one row per installment purchase with parcels and amount paid, no one-off purchases', () => {
    wrap(<FinanceView data={DTO} />);
    expect(screen.queryByRole('heading', { name: 'Onde mais gastou' })).not.toBeInTheDocument();
    const tile = within(screen.getByRole('region', { name: 'Parcelas já pagas' }));
    const row = tile.getByText('Loja').closest('li')!;
    expect(row).toHaveTextContent('2/4');
    expect(row).toHaveTextContent(/R\$\s?200,00 pagos de R\$\s?400,00/);
    expect(tile.queryByText('Feira')).not.toBeInTheDocument();
  });
});

describe('Parcelas já pagas mirrors Parcelamentos', () => {
  it('lists exactly the purchases Parcelamentos lists, never finished ones', () => {
    const old = { ...e('Vestuário', 80, { merchant: 'Loja Antiga', date: '2025-11-01', installmentN: 3, installmentTotal: 3 }) };
    const data: FinanceDTO = { ...DTO, statements: [{ ...DTO.statements[0]!, entries: [...DTO.statements[0]!.entries, old] }, ...DTO.statements.slice(1)] };
    wrap(<FinanceView data={data} />);
    const tile = within(screen.getByRole('region', { name: 'Parcelas já pagas' }));
    expect(tile.getByText('Loja').closest('li')).toBeInTheDocument();
    expect(tile.queryByText(/Loja Antiga/)).not.toBeInTheDocument();
    expect(tile.getByText(/R\$\s?200 pagos nas compras em andamento/)).toBeInTheDocument();
  });
});

describe('month shared between tabs', () => {
  it('keeps the month picked in one tab when switching to another', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok(FULL)));
    wrap(<FinancePage />);
    expect(await screen.findByRole('heading', { name: /Resumo de março de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(screen.getByRole('heading', { name: /Resumo de fevereiro de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Cartão' }));
    expect(screen.getByRole('heading', { name: /Fatura de fevereiro de 2026/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fatura anterior' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Visão geral' }));
    expect(screen.getByRole('heading', { name: /Resumo de janeiro de 2026/ })).toBeInTheDocument();
  });

  it('shows the closest earlier month in a tab that lacks the picked one', async () => {
    vi.stubGlobal('fetch', vi.fn(() => ok({ ...FULL, accountMonths: [{ ...account, ref: '2026-01', entries: account.entries.map((x) => ({ ...x, date: x.date.replace('2026-03', '2026-01') })) }, account] })));
    wrap(<FinancePage />);
    await screen.findByRole('heading', { name: /Resumo de/ });
    fireEvent.click(screen.getByRole('radio', { name: 'Cartão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fatura anterior' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Conta' }));
    expect(screen.getByRole('heading', { name: /Conta corrente de janeiro de 2026/ })).toBeInTheDocument();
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

describe('Zonas 2 in Financeiro', () => {
  const noTextColor = /text-(ink|accent|good|warn|bad|calm)/;

  it('overview: the surplus is the one hero, compact, in one ink, and no tile is colored', () => {
    wrap(<FinanceOverview data={FULL} />);
    const hero = screen.getByTestId('kpi-surplus');
    expect(hero).toHaveClass('tile-hero');
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
    expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
    expect(hero.innerHTML).not.toMatch(noTextColor);
    // compact: it keeps the grid span of the other KPIs
    expect(hero).toHaveClass('lg:col-span-3');
    expect(screen.getByTestId('kpi-income')).toHaveClass('lg:col-span-3');
  });

  it('overview: every KPI number uses the KPI size', () => {
    wrap(<FinanceOverview data={FULL} />);
    expect(within(screen.getByTestId('kpi-income')).getByText(/R\$\s?5\.000,00/)).toHaveClass('num-kpi');
    expect(within(screen.getByTestId('kpi-spending')).getByText(/^R\$\s?1\.490,00$/)).toHaveClass('num-kpi');
    expect(within(screen.getByTestId('kpi-surplus')).getByText(/R\$\s?3\.510,00/)).toHaveClass('num-kpi');
    expect(within(screen.getByTestId('kpi-invested')).getByText(/^R\$\s?1\.000$/)).toHaveClass('num-kpi');
  });

  it('overview: a negative surplus is told by its sign inside the hero, with no status color', () => {
    // Synthetic month with spending above income.
    const poor = { ...account, entries: account.entries.map((x) => (x.nature === 'income' ? { ...x, amount: 1000 } : x)) };
    wrap(<FinanceOverview data={{ ...FULL, accountMonths: [poor] }} />);
    const hero = screen.getByTestId('kpi-surplus');
    expect(hero.textContent).toMatch(/[−-]\s?R\$\s?490,00/);
    expect(hero.innerHTML).not.toMatch(noTextColor);
  });

  it('card tab: the bill total is the one hero, in one ink, and no tile is colored', () => {
    wrap(<FinanceView data={DTO} />);
    const hero = screen.getByTestId('kpi-total');
    expect(hero).toHaveClass('tile-hero');
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
    expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
    expect(hero.innerHTML).not.toMatch(noTextColor);
    expect(hero).toHaveTextContent(/−6% vs fevereiro/);
    expect(within(hero).getByText(/R\$\s?750,00/)).toHaveClass('num-kpi');
  });

  it('panorama: the surplus of the period is the one hero and no tile is colored', () => {
    wrap(<FinancePanorama data={FULL} currentRef="2026-11" />);
    const hero = screen.getByTestId('pano-surplus');
    expect(hero).toHaveClass('tile-hero');
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
    expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
    expect(hero.innerHTML).not.toMatch(noTextColor);
    expect(within(screen.getByTestId('pano-income')).getByText(/^R\$\s?5\.000,00$/)).toHaveClass('num-kpi');
  });

  it('account tab: no hero and no colored tile', () => {
    wrap(<AccountView months={[account]} colorOf={() => 'var(--color-cat1)'} />);
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(0);
    expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
  });

});

describe('KPI numbers fit their tile', () => {
  it('makes every KPI tile a size container, so the number can shrink with it', () => {
    wrap(<FinanceOverview data={FULL} />);
    for (const id of ['kpi-income', 'kpi-spending', 'kpi-surplus', 'kpi-invested']) expect(screen.getByTestId(id)).toHaveClass('@container');
  });

  it('does the same on the card tab and the panorama', () => {
    const card = wrap(<FinanceView data={DTO} />);
    expect(screen.getByTestId('kpi-total')).toHaveClass('@container');
    card.unmount();
    wrap(<FinancePanorama data={FULL} currentRef="2026-11" />);
    for (const id of ['pano-income', 'pano-spending', 'pano-surplus', 'pano-invested']) expect(screen.getByTestId(id)).toHaveClass('@container');
  });
});

describe('Zonas 2 with income hidden', () => {
  const noTextColor = /text-(ink|accent|good|warn|bad|calm)/;

  it('overview: spending takes the hero when income and surplus are hidden', () => {
    wrap(<FinanceOverview data={FULL} hideIncome hideInvestments />);
    expect(screen.queryByTestId('kpi-surplus')).toBeNull();
    const hero = screen.getByTestId('kpi-spending');
    expect(hero).toHaveClass('tile-hero', '@container');
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
    expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
    expect(hero.innerHTML).not.toMatch(noTextColor);
  });

  it('overview: spending is a plain tile while the surplus is on screen', () => {
    wrap(<FinanceOverview data={FULL} />);
    expect(screen.getByTestId('kpi-spending')).not.toHaveClass('tile-hero');
    expect(screen.getByTestId('kpi-surplus')).toHaveClass('tile-hero');
  });

  it('panorama: spending takes the hero when income and surplus are hidden', () => {
    wrap(<FinancePanorama data={FULL} currentRef="2026-11" hideIncome hideInvestments />);
    expect(screen.queryByTestId('pano-surplus')).toBeNull();
    const hero = screen.getByTestId('pano-spending');
    expect(hero).toHaveClass('tile-hero', '@container');
    expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
    expect(hero.innerHTML).not.toMatch(noTextColor);
  });
});
