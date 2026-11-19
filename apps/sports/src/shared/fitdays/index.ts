import type { ImportRow } from '../api-types';
import { readFirstSheet } from './biff8';
import { parseCsv } from './csv';
import { normalizeGrid } from './normalize';
import { isOle2, readStream } from './ole2';

export class FitdaysFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FitdaysFormatError';
  }
}

const NOT_FITDAYS = 'Este arquivo não parece ser uma exportação do Fitdays. No app, use Exportar dados e escolha o arquivo gerado.';

/** UTF-8 when the bytes are valid UTF-8; otherwise Windows-1252 (what Excel on Windows saves as CSV). */
function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** A CSV is text: no NUL bytes and at least one separator in the first line. */
function looksLikeCsv(text: string): boolean {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  return !text.includes('\u0000') && (first.includes(';') || first.includes(','));
}

/**
 * Reads the Fitdays export: the legacy Excel file the app writes (even when named .csv) or a real CSV.
 * Rows are returned in file order; rows without a valid date or weight are counted in `invalid`.
 */
export function readFitdaysFile(bytes: Uint8Array): { rows: ImportRow[]; invalid: number } {
  let grid: string[][];
  if (isOle2(bytes)) {
    const workbook = readStream(bytes, ['Workbook', 'Book']);
    if (!workbook) throw new FitdaysFormatError(NOT_FITDAYS);
    try {
      grid = readFirstSheet(workbook);
    } catch {
      throw new FitdaysFormatError('Não foi possível ler a planilha. O arquivo pode estar corrompido; exporte de novo no Fitdays.');
    }
  } else {
    const text = decodeText(bytes);
    if (!bytes.length || !looksLikeCsv(text)) throw new FitdaysFormatError(NOT_FITDAYS);
    grid = parseCsv(text);
  }
  const { rows, invalid, hasColumns } = normalizeGrid(grid);
  if (!hasColumns) throw new FitdaysFormatError(`${NOT_FITDAYS} (faltam as colunas Data e Peso)`);
  return { rows, invalid };
}
