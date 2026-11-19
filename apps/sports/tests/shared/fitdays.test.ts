import { describe, expect, it } from 'vitest';
import { FitdaysFormatError, readFitdaysFile } from '../../src/shared/fitdays';
import { FITDAYS_HEADER, fullRow, makeXls, oldRow } from './fitdays/make-xls';

const sample = () => [FITDAYS_HEADER, oldRow('12:01 04/11/2020', '82.9', '18.9'), oldRow('21:37 11/11/2020', '83.5', '19.0'), fullRow('08:10 13/11/2026')];

const toCsv = (rows: string[][], sep: string) => '﻿' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(sep)).join('\r\n');

describe('readFitdaysFile', () => {
  it('parses a BIFF8 workbook (old and full rows)', () => {
    const { rows, invalid } = readFitdaysFile(makeXls(sample()));
    expect(invalid).toBe(0);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ measuredAt: '2020-11-04T12:01', weightKg: 82.9, fatPct: 18.9, bmrKcal: 1902, fatMassKg: null, bodyScore: null });
    const last = rows[2]!;
    expect(last).toMatchObject({ measuredAt: '2026-11-13T08:10', weightKg: 71, subcutaneousFatPct: 6.3, fatMassKg: 6.2, skeletalMuscleKg: 36.9, bodyScore: 85, asmi: 9.7 });
    expect(last.extras.ranges.weightKg).toEqual([56, 75.7]);
    expect(last.extras.fatSegments?.rightArm).toEqual({ kg: 0.1, pct: 19.4, label: 'Baixo' });
    expect(last.extras.muscleSegments?.trunk).toEqual({ kg: 28.2, pct: 113.6, label: 'Alto' });
    expect(last.extras.impedance?.trunk).toEqual({ z20: 15.1, z100: 8 });
    expect(last.extras.raw?.Peso).toBe('71.0(56.0-75.7)kg');
    expect(Object.keys(last.extras.raw ?? {})).toHaveLength(FITDAYS_HEADER.length);
  });

  it('handles an SST split across CONTINUE records', () => {
    const rows = [FITDAYS_HEADER, ...Array.from({ length: 400 }, (_, i) => oldRow(`07:${String(i % 60).padStart(2, '0')} ${String((i % 28) + 1).padStart(2, '0')}/0${(i % 9) + 1}/2021`, (70 + i / 10).toFixed(1), '15.0'))];
    expect(readFitdaysFile(makeXls(rows)).rows).toHaveLength(400);
  });

  it('reads a real CSV with ; separator, quotes, BOM and decimal comma', () => {
    const rows = sample().map((r, i) => (i === 0 ? r : r.map((c) => c.replace(/(\d)\.(\d)/g, '$1,$2'))));
    const csv = new TextEncoder().encode(toCsv(rows, ';'));
    const parsed = readFitdaysFile(csv);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]).toMatchObject({ weightKg: 82.9, fatPct: 18.9 });
    expect(parsed.rows[2]!.extras.ranges.weightKg).toEqual([56, 75.7]);
  });

  it('reads a CSV saved by Excel in Windows-1252 (no BOM): accented headers still match', () => {
    const text = toCsv(sample(), ';').replace(/^﻿/, '');
    const cp1252 = Uint8Array.from([...text].map((c) => c.charCodeAt(0)));
    const last = readFitdaysFile(cp1252).rows[2]!;
    expect(last).toMatchObject({ weightKg: 71, subcutaneousFatPct: 6.3, skeletalMuscleKg: 36.9, bodyScore: 85 });
    expect(last.extras.muscleSegments?.trunk).toEqual({ kg: 28.2, pct: 113.6, label: 'Alto' });
  });

  it('reads a comma CSV too', () => {
    expect(readFitdaysFile(new TextEncoder().encode(toCsv(sample(), ','))).rows).toHaveLength(3);
  });

  it('counts rows without a valid date or weight as invalid and skips empty rows', () => {
    const rows = [...sample(), oldRow('sem data', '80.0', '15.0'), oldRow('07:00 01/01/2021', '- -', '15.0'), FITDAYS_HEADER.map(() => '')];
    const parsed = readFitdaysFile(makeXls(rows));
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.invalid).toBe(2);
  });

  it('treats a weight outside 20–300 kg as an invalid row and drops absurd numbers to empty', () => {
    const glitch = oldRow('07:00 02/01/2021', '5.0', '15.0');
    const absurd = oldRow('07:00 03/01/2021', '80.0', '999999');
    const parsed = readFitdaysFile(makeXls([...sample(), glitch, absurd]));
    expect(parsed.invalid).toBe(1);
    expect(parsed.rows).toHaveLength(4);
    expect(parsed.rows[3]).toMatchObject({ weightKg: 80, fatPct: null });
  });

  it('rejects a file that is neither OLE2 nor CSV', () => {
    expect(() => readFitdaysFile(new TextEncoder().encode('%PDF-1.4\n%âãÏÓ\n1 0 obj'))).toThrow(FitdaysFormatError);
    expect(() => readFitdaysFile(new TextEncoder().encode('%PDF-1.4\n'))).toThrow(/não parece ser uma exportação do Fitdays/);
    expect(() => readFitdaysFile(new Uint8Array())).toThrow(FitdaysFormatError);
  });

  it('rejects a spreadsheet without Data/Peso columns', () => {
    expect(() => readFitdaysFile(makeXls([['Nome', 'Idade'], ['Ana', '30']]))).toThrow(FitdaysFormatError);
  });

  it('reads a small workbook stored in the mini stream', () => {
    const bytes = makeXls([['Data', 'Peso', 'Gordura corporal'], ['08:10 13/11/2026', '71.0(56.0-75.7)kg', '8.8%']], { mini: true });
    const { rows } = readFitdaysFile(bytes);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ measuredAt: '2026-11-13T08:10', weightKg: 71, fatPct: 8.8 });
  });

  it('reads a single-measurement export', () => {
    const { rows } = readFitdaysFile(makeXls([FITDAYS_HEADER, fullRow('08:10 13/11/2026')]));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.weightKg).toBe(71);
  });
});
