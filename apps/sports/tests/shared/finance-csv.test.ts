import { describe, expect, it } from 'vitest';
import { FinanceFormatError, parseFinanceCsv } from '../../src/shared/finance/csv';

/** Synthetic data only. */
const HEADER = 'tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio';
const SAMPLE = [
  HEADER,
  'fatura;2026-01;2026-01-10;Cartão Exemplo;;;;;150.00;;',
  'resumo;2026-01;2026-01-03;fechamento;;;;;;;',
  'resumo;2026-01;;saldo_financiado;;;;;0.00;;',
  'resumo;2026-01;;limite_total;;;;;5000.00;;',
  'resumo;2026-01;;limite_disponivel;;;;;4000.00;;',
  'resumo;2026-01;;parcelas_proxima_fatura;;;;;100.00;;',
  'resumo;2026-01;;parcelas_demais_faturas;;;;;700.00;;',
  'pagamento;2026-01;2025-12-15;Pagamento via conta;;;;;90.00;;',
  'lancamento;2026-01;2025-12-20;PADARIA X;Padaria X;supermercado;Mercado;;40.00;;',
  'lancamento;2026-01;2025-10-05;LOJA Y 03/10;Loja Y;vestuário;Vestuário;03/10;100.00;;',
  'lancamento;2026-01;2025-12-28;SERVICO Z;Serviço Z;internacional;Assinaturas;;9.70;1.80;',
  'iof;2026-01;2026-01-03;Repasse de IOF;;;Taxas;;0.30;;',
  'investimento;;2026-01-05;Fundo Exemplo;;;;;1000.00;;',
  'rendimento;;2026-01-05;Fundo Exemplo;;;;;12.00;;2025-12-05',
].join('\r\n');

describe('parseFinanceCsv', () => {
  it('reads statements, entries and balances from the financeiro v1 format', () => {
    const { data, errors, checks } = parseFinanceCsv(`﻿${SAMPLE}`);
    expect(errors).toEqual([]);
    expect(data.statements).toHaveLength(1);
    const s = data.statements[0]!;
    expect(s).toMatchObject({ card: 'Cartão Exemplo', ref: '2026-01', dueDate: '2026-01-10', closingDate: '2026-01-03', total: 150, financed: 0, limitTotal: 5000, limitAvailable: 4000, nextInstallments: 100, otherInstallments: 700, prevTotal: null });
    expect(s.entries.map((e) => e.kind)).toEqual(['payment', 'purchase', 'purchase', 'purchase', 'iof']);
    expect(s.entries[2]).toMatchObject({ date: '2025-10-05', merchant: 'Loja Y', category: 'Vestuário', segment: 'vestuário', installmentN: 3, installmentTotal: 10, amount: 100 });
    expect(s.entries[3]).toMatchObject({ amountUsd: 1.8, segment: 'internacional' });
    expect(s.entries[4]).toMatchObject({ kind: 'iof', amount: 0.3, category: 'Taxas' });
    expect(data.accountMonths).toEqual([]);
    expect(data.balances).toEqual([
      { kind: 'balance', account: 'Fundo Exemplo', date: '2026-01-05', startDate: null, amount: 1000 },
      { kind: 'yield', account: 'Fundo Exemplo', date: '2026-01-05', startDate: '2025-12-05', amount: 12 },
    ]);
    expect(checks).toEqual([{ ref: '2026-01', expected: 150, computed: 150, ok: true }]);
  });

  it('flags a statement whose entries do not add up to its total', () => {
    const { checks } = parseFinanceCsv(SAMPLE.replace('fatura;2026-01;2026-01-10;Cartão Exemplo;;;;;150.00', 'fatura;2026-01;2026-01-10;Cartão Exemplo;;;;;155.00'));
    expect(checks).toEqual([{ ref: '2026-01', expected: 155, computed: 150, ok: false }]);
  });

  it('accepts a decimal comma (file re-saved by Excel in Portuguese)', () => {
    const { data, errors } = parseFinanceCsv(SAMPLE.replace(';40.00;', ';40,00;'));
    expect(errors).toEqual([]);
    expect(data.statements[0]!.entries[1]!.amount).toBe(40);
  });

  it('reports bad lines with their line number and keeps reading', () => {
    const bad = [HEADER, 'fatura;2026-01;2026-01-10;Cartão;;;;;10.00;;', 'lancamento;2026-01;2025-12-20;X;X;;Mercado;;abc;;', 'xpto;2026-01;;;;;;;1;;', 'lancamento;2026-02;2026-01-20;Y;Y;;Mercado;;5.00;;', 'lancamento;2026-01;2026-13-01;Z;Z;;Mercado;;5.00;;', 'lancamento;2026-01;2026-01-02;W;W;;Mercado;3/x;5.00;;'].join('\n');
    const { errors } = parseFinanceCsv(bad);
    expect(errors).toEqual([
      'Linha 3: valor inválido "abc".',
      'Linha 4: tipo desconhecido "xpto".',
      'Linha 5: a fatura 2026-02 não tem a linha "fatura".',
      'Linha 6: data inválida "2026-13-01".',
      'Linha 7: parcela inválida "3/x" (use n/m).',
    ]);
  });

  it('applies the server limits so the import never fails halfway on a 400', () => {
    const long = 'X'.repeat(201);
    const bad = [HEADER, 'fatura;2026-13;2026-01-10;Cartão;;;;;10.00;;', 'fatura;2026-01;2026-01-10;Cartão;;;;;10.00;;', `lancamento;2026-01;2026-01-02;${long};X;;Mercado;;5.00;;`, 'lancamento;2026-01;2026-01-02;Y;Y;;Mercado;0/10;5.00;;', 'lancamento;2026-01;2026-01-02;Y;Y;;Mercado;4/3;5.00;;'].join('\n');
    expect(parseFinanceCsv(bad).errors).toEqual([
      'Linha 2: fatura inválida "2026-13" (use AAAA-MM).',
      'Linha 4: descricao com mais de 200 caracteres.',
      'Linha 5: parcela inválida "0/10" (use n/m).',
      'Linha 6: parcela inválida "4/3" (use n/m).',
    ]);
    const many = [HEADER, 'fatura;2026-01;2026-01-10;Cartão;;;;;251.00;;', ...Array.from({ length: 251 }, () => 'lancamento;2026-01;2026-01-02;Y;Y;;Mercado;;1.00;;')].join('\n');
    expect(parseFinanceCsv(many).errors).toEqual(['A fatura 2026-01 tem 251 lançamentos; o limite por fatura é 250.']);
  });

  it('refuses a number that could mean thousands ("1.508") instead of reading 1,508', () => {
    expect(parseFinanceCsv(SAMPLE.replace(';40.00;', ';1.508;')).errors).toEqual(['Linha 10: valor ambíguo "1.508" (use 1508.00).']);
    expect(parseFinanceCsv(SAMPLE.replace(';40.00;', ';1.508,33;')).errors).toEqual(['Linha 10: valor inválido "1.508,33".']);
  });

  it('counts line numbers including blank lines', () => {
    expect(parseFinanceCsv([HEADER, '', 'xpto;;;;;;;;1;;'].join('\n')).errors).toEqual(['Linha 3: tipo desconhecido "xpto".']);
  });

  it('rejects text that was decoded with the wrong encoding', () => {
    expect(() => parseFinanceCsv(SAMPLE.replace('Cartão', 'Cart�o'))).toThrow(/codificação/);
  });

  it('reads checking-account rows by month, with their nature and signed value', () => {
    const H = `${HEADER};natureza`;
    const csv = [
      H,
      'conta;2026-01;2026-01-20;EMPRESA X;Empresa X;PIX RECEBIDO;Salário;;5000.00;;;receita',
      'conta;2026-01;2026-01-21;FATURA PAGA;Cartão;PAGAMENTO DE FATURA;Cartão de crédito;;-150.00;;;movimentacao',
      'conta;2026-02;2026-02-02;FULANO;Barbeiro;PIX ENVIADO;Serviços;;-40.00;;;gasto',
    ].join('\n');
    const { data, errors } = parseFinanceCsv(csv);
    expect(errors).toEqual([]);
    expect(data.statements).toEqual([]);
    expect(data.accountMonths.map((m) => [m.ref, m.entries.length])).toEqual([['2026-01', 2], ['2026-02', 1]]);
    expect(data.accountMonths[0]!.entries[1]).toEqual({ date: '2026-01-21', kind: 'PAGAMENTO DE FATURA', description: 'FATURA PAGA', merchant: 'Cartão', category: 'Cartão de crédito', nature: 'transfer', amount: -150 });
    expect(data.accountMonths[1]!.entries[0]).toMatchObject({ nature: 'expense', amount: -40 });
  });

  it('checks the nature and the month of account rows', () => {
    const H = `${HEADER};natureza`;
    const csv = [H, 'conta;2026-01;2026-01-20;X;X;PIX;Outros;;-1.00;;;', 'conta;2026-01;2026-01-20;X;X;PIX;Outros;;-1.00;;;talvez', 'conta;2026-01;2026-02-01;X;X;PIX;Outros;;-1.00;;;gasto'].join('\n');
    expect(parseFinanceCsv(csv).errors).toEqual([
      'Linha 2: falta a natureza (receita, gasto ou movimentacao).',
      'Linha 3: natureza inválida "talvez" (receita, gasto ou movimentacao).',
      'Linha 4: a data 2026-02-01 não é do mês 2026-01.',
    ]);
  });

  it('rejects a file without the financeiro columns', () => {
    expect(() => parseFinanceCsv('Data;Peso\n12:00 01/01/2026;70')).toThrow(FinanceFormatError);
    expect(() => parseFinanceCsv('')).toThrow(/não parece ser o CSV do Financeiro/);
  });
});
