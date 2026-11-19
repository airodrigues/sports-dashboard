import type { BodyExtras, BodySegment, ImportOnlyField, ImportRow, SegmentPart, FormField } from '../api-types';

type NumField = Exclude<FormField, never> | ImportOnlyField;

/** Header (normalized) → numeric field. Headers are matched after trimming, lowercasing and collapsing spaces. */
const FIELD_BY_HEADER: Record<string, NumField> = {
  peso: 'weightKg',
  imc: 'bmi',
  'gordura corporal': 'fatPct',
  'gordura subcutânea': 'subcutaneousFatPct',
  'gordura visceral': 'visceralFat',
  'água corporal': 'waterPct',
  'massa musc. esquelética': 'skeletalMusclePct',
  'massa muscular': 'muscleKg',
  'massa óssea': 'boneKg',
  proteína: 'proteinPct',
  tmb: 'bmrKcal',
  'idade metabólica': 'bodyAge',
  'massa gorda': 'fatMassKg',
  'teor de umidade': 'waterKg',
  'músculo esquelético': 'skeletalMuscleKg',
  'taxa muscular': 'muscleRatePct',
  'massa protéica': 'proteinMassKg',
  obesidade: 'obesityPct',
  'massa livre de gordura': 'fatFreeMassKg',
  asmi: 'asmi',
  'pontuação corporal': 'bodyScore',
  'peso-alvo recomendado': 'targetWeightKg',
  'controle de peso': 'weightControlKg',
  'controle de gordura': 'fatControlKg',
  'controle muscular': 'muscleControlKg',
};

const PARTS: Record<string, SegmentPart> = {
  'right arm': 'rightArm',
  'left arm': 'leftArm',
  trunk: 'trunk',
  'right leg': 'rightLeg',
  'left leg': 'leftLeg',
};

export const normHeader = (h: string) => h.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

/** Bounds shared with POST /api/body/import. */
export const WEIGHT_MIN = 20;
export const WEIGHT_MAX = 300;
export const NUM_MIN = -1000;
export const NUM_MAX = 100_000;

const MISSING = /^\s*(-\s*)*-?\s*$/;

/** Leading number of a cell ("71.0(56.0-75.7)kg" → 71; "82,9kg" → 82.9); null when missing. */
export function cellNumber(s: string): number | null {
  if (MISSING.test(s)) return null;
  const m = /-?\d+(?:[.,]\d+)?/.exec(s);
  return m ? Number(m[0].replace(',', '.')) : null;
}

/** Normal range written as "(lo-hi)" inside a cell. */
export function cellRange(s: string): [number, number] | null {
  const m = /\((\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)\)/.exec(s);
  return m ? [Number(m[1]!.replace(',', '.')), Number(m[2]!.replace(',', '.'))] : null;
}

/** "0.1kg/19.4%/Baixo" → segment. */
export function cellSegment(s: string): BodySegment | null {
  if (MISSING.test(s)) return null;
  const [kg = '', pct = '', label = ''] = s.split('/');
  return { kg: cellNumber(kg), pct: cellNumber(pct), label: label.trim() || null };
}

/** "260.3/227.6" → impedance at 20 kHz / 100 kHz. */
export function cellImpedance(s: string): { z20: number | null; z100: number | null } | null {
  if (MISSING.test(s)) return null;
  const [a = '', b = ''] = s.split('/');
  return { z20: cellNumber(a), z100: cellNumber(b) };
}

/** "12:01 04/11/2020" (or "04/11/2020 12:01") → "2020-11-04T12:01" (local time, minute precision). */
export function cellDate(s: string): string | null {
  const t = s.trim();
  let m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return iso(m[5]!, m[4]!, m[3]!, m[1]!, m[2]!);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (m) return iso(m[3]!, m[2]!, m[1]!, m[4]!, m[5]!);
  return null;
}

function iso(y: string, mo: string, d: string, h: string, mi: string): string | null {
  const [Y, M, D, H, I] = [y, mo, d, h, mi].map(Number) as [number, number, number, number, number];
  if (M < 1 || M > 12 || D < 1 || D > 31 || H > 23 || I > 59) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${Y}-${p(M)}-${p(D)}T${p(H)}:${p(I)}`;
}

const EMPTY_FIELDS = (): Record<Exclude<NumField, 'weightKg'>, null> =>
  Object.fromEntries(
    Object.values(FIELD_BY_HEADER)
      .filter((f) => f !== 'weightKg')
      .map((f) => [f, null]),
  ) as Record<Exclude<NumField, 'weightKg'>, null>;

/** Turns a grid (header row + data rows) into import rows. Throws when Data/Peso columns are missing. */
export function normalizeGrid(grid: string[][]): { rows: ImportRow[]; invalid: number; hasColumns: boolean } {
  const header = grid[0] ?? [];
  const keys = header.map(normHeader);
  if (!keys.includes('data') || !keys.includes('peso')) return { rows: [], invalid: 0, hasColumns: false };
  const rows: ImportRow[] = [];
  let invalid = 0;
  for (const cells of grid.slice(1)) {
    if (cells.every((c) => (c ?? '').trim() === '')) continue;
    const extras: BodyExtras = { ranges: {}, raw: {} };
    const out: Record<string, unknown> = { ...EMPTY_FIELDS() };
    let measuredAt: string | null = null;
    keys.forEach((key, i) => {
      const cell = (cells[i] ?? '').trim();
      extras.raw![header[i]!] = cell;
      if (key === 'data') return void (measuredAt = cellDate(cell));
      if (key === 'frequência cardíaca') return void (extras.heartRate = cellNumber(cell));
      if (key === 'índice de coração') return void (extras.heartIndex = cellNumber(cell));
      const field = FIELD_BY_HEADER[key];
      if (field) {
        const n = cellNumber(cell);
        // Same bounds the server enforces: an absurd value becomes empty instead of failing the whole file.
        out[field] = n !== null && n >= NUM_MIN && n <= NUM_MAX ? n : null;
        const r = cellRange(cell);
        if (r) extras.ranges[field] = r;
        return;
      }
      const m = /^(right arm|left arm|trunk|right leg|left leg)-(.+)$/.exec(key);
      const part = m ? PARTS[m[1]!] : undefined;
      if (!part) return;
      if (m![2]!.includes('gordura segmentar')) {
        const seg = cellSegment(cell);
        if (seg) (extras.fatSegments ??= {})[part] = seg;
      } else if (m![2]!.includes('equilíbrio muscular')) {
        const seg = cellSegment(cell);
        if (seg) (extras.muscleSegments ??= {})[part] = seg;
      } else if (m![2]!.includes('impedância')) {
        const z = cellImpedance(cell);
        if (z) (extras.impedance ??= {})[part] = z;
      }
    });
    const w = out.weightKg;
    if (!measuredAt || typeof w !== 'number' || w < WEIGHT_MIN || w > WEIGHT_MAX) {
      invalid++;
      continue;
    }
    rows.push({ ...(out as Omit<ImportRow, 'measuredAt' | 'extras'>), measuredAt, extras });
  }
  return { rows, invalid, hasColumns: true };
}
