# Fitdays Import and Composição Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import the Fitdays export (legacy .xls disguised as .csv, or a real CSV) with no duplicates and no data loss, and turn `/composicao` into the body-composition dashboard from the approved preview, plus a compact card on the main panel.

**Architecture:**
- **Parsing:** a dependency-free parser in `src/shared/fitdays/` (OLE2 + BIFF8 + CSV, then row normalization) runs in the browser.
- **Writing:** the Worker gains migration `0004` (new columns, `extras` JSON, a unique minute-precision `measured_at`) and `POST /api/body/import` (dedupe plus enriching manual rows).
- **Analysis:** pure functions in `src/shared/metrics/body-analysis.ts`; the dashboard renders them with Zonas components.

**Tech Stack:** TypeScript, Hono + Drizzle + D1, React 19, TanStack Query/Router, Tailwind 4, Recharts 3 / hand-written SVG, Vitest (workers pool, node, jsdom).

**Spec:** `docs/superpowers/specs/2026-11-18-composicao-fitdays-design.md`. The visual reference is `.superpowers/brainstorm/1954-1795043238/content/body-dashboard-v2.html` (git-ignored, real data: **never copy into the repo**).

## Global Constraints

- **No new dependencies.** The parser is hand-written.
- **The owner's real data never enters git.** Tests use synthetic files built by a test helper.
- **Dedupe key:** `measured_at` truncated to minutes (`yyyy-MM-ddTHH:mm`), unique.
- **Import never overwrites a filled value.**
  - A manual row within ±30 min of an imported one is enriched: nulls get filled and `source` becomes `'fitdays'`.
  - Rows already imported are skipped.
- **Raw data:** `extras.raw` keeps the whole original row. `GET /api/body` omits `raw`.
- **Gaps:** gaps over 60 days break lines and areas.
- **Baselines:** the 3-month and 1-year baselines are the closest measurement to the target date within ±21 days, excluding the latest; ties go to the earlier one.
- **Corpo × treino:** consecutive pairs ≤ 60 days apart, both in the last 12 months. Weekly running km comes from `/api/analysis?period=1y&sport=running`, using weeks with `weekStart` in `[tᵢ, tᵢ₊₁)`. The sentence appears only with n ≥ 8 and |r| ≥ 0.4.
- **Fat-share sentence:** only when |Δweight| ≥ 1 kg. **Recomposition sentence:** in the last 6 months, |Δweight| ≤ 1 kg and Δmuscle ≥ +0.5 kg.
- **Look and motion:**
  - Zonas tokens, `usePageFirstLoad('body', ready)`, `.stagger`, `CountUp`.
  - Data colors only from the validated tokens: lean `--color-z2`, fat `--color-z5`, fat % `--color-accent`.
- **Layout:** 375 px has no horizontal scroll, and reduced motion is respected.

## Review Focus

1. **Re-importing the same full file** finds 0 new and changes nothing. Pinned in Task 2.
2. **A manual weigh-in typed 10 min before** the imported one is enriched, not duplicated, and its typed values are kept. Pinned in Task 2.
3. **Old rows without fat mass or segments (`- -`):** derived fat mass is used, and segment and range sections hide. Pinned in Tasks 4 and 6.
4. **A real CSV re-saved by Excel** (`;` separator, quotes, BOM, decimal comma) imports the same values. Pinned in Task 1.
5. **A non-Fitdays file** (PDF, random spreadsheet, empty file) shows a clear error and imports nothing. Pinned in Tasks 1 and 5.

---

### Task 1: Fitdays file parser

**Files:**
- Create: `src/shared/fitdays/ole2.ts`, `biff8.ts`, `csv.ts`, `normalize.ts`, `index.ts`
- Create: `tests/shared/fitdays/make-xls.ts` (test helper: writes a minimal OLE2 + BIFF8 workbook with SST + LABELSST, splitting the SST into CONTINUE records when it exceeds 8224 bytes)
- Test: `tests/shared/fitdays.test.ts`

**Interfaces:**
- Produces, in `src/shared/api-types.ts`:
  - `BodySegment = { kg: number | null; pct: number | null; label: string | null }`
  - `BodyExtras = { ranges: Record<string, [number, number]>; fatSegments?: Record<SegmentPart, BodySegment>; muscleSegments?: Record<SegmentPart, BodySegment>; impedance?: Record<SegmentPart, { z20: number | null; z100: number | null }>; heartRate?: number | null; heartIndex?: number | null; raw?: Record<string, string> }`
  - `SegmentPart = 'rightArm' | 'leftArm' | 'trunk' | 'rightLeg' | 'leftLeg'`
  - `ImportRow` = the 11 existing fields + `measuredAt` + the 14 new numeric fields (`subcutaneousFatPct, fatMassKg, fatFreeMassKg, skeletalMuscleKg, muscleRatePct, proteinMassKg, waterKg, asmi, bodyScore, obesityPct, targetWeightKg, weightControlKg, fatControlKg, muscleControlKg`) + `extras: BodyExtras`
- Produces in `src/shared/fitdays/index.ts`:
  - `readFitdaysFile(bytes: Uint8Array): { rows: ImportRow[]; invalid: number }`
  - It throws `FitdaysFormatError` with a pt-BR message for a non-OLE2, non-CSV file, or for missing `Data` / `Peso` columns.
- Header → field mapping is the table in the spec ("Mapping to the existing fields" and the new-column list), keyed **by header text** after trimming and collapsing whitespace.

- [ ] **Step 1: Write the failing tests** (`fitdays.test.ts`)
  - `parses a BIFF8 workbook built by the helper`:
    - 3 rows; the first `{ measuredAt: '2020-11-04T12:01', weightKg: 82.9, fatPct: 18.9, bmrKcal: 1902 }` with `fatMassKg: null`;
    - the last has `weightKg: 71`, `extras.ranges.weightKg` `[56, 75.7]`, `fatSegments.rightArm` `{ kg: 0.1, pct: 19.4, label: 'Baixo' }` and `impedance.trunk` `{ z20: 15.1, z100: 8 }`;
    - `extras.raw.Peso` is `'71.0(56.0-75.7)kg'`.
  - `handles an SST split across CONTINUE records`: a helper workbook with 400 rows reads back 400 rows.
  - `reads a real CSV with ; separator, quotes, BOM and decimal comma` and gets the same values as the xls case.
  - `counts rows without a valid date or weight as invalid`: 1 invalid, the others kept.
  - `rejects a file that is neither OLE2 nor CSV`: `%PDF-1.4…` bytes throw `FitdaysFormatError`, whose message contains "não parece ser uma exportação do Fitdays".
  - `rejects a spreadsheet without Data/Peso columns`.
  - `reads a single-measurement export`.
- [ ] **Step 2: Run** `pnpm exec vitest run --project shared tests/shared/fitdays.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
  - **`ole2.ts`:** `readStream(bytes, name): Uint8Array`, covering header, DIFAT, FAT, directory and the mini stream when the size is below the cutoff.
  - **`biff8.ts`:** `readFirstSheet(workbook): string[][]`, handling SST + CONTINUE (including the per-fragment compression flag), LABELSST, LABEL, NUMBER, RK, MULRK, and stopping at the first sheet's EOF.
  - **`csv.ts`:** `parseCsv(text): string[][]`; it autodetects `,`/`;` and handles quotes and BOM.
  - **`normalize.ts`:** cell parsing (`num`, `range`, segment, impedance, `- -` → null, `HH:mm dd/MM/yyyy` → ISO minutes).
  - The explorer at `scratchpad/read-xls.cjs` from the conversation is a reference for OLE2 and SST.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): Fitdays export parser (xls/csv) without dependencies`.

### Task 2: Storage and import endpoint

**Files:**
- Modify: `src/worker/db/schema.ts`, `src/worker/routes/crud.ts`, `src/shared/api-types.ts` (`BodyDTO` gains the new fields and `extras` without `raw`, plus `source`)
- Create: `migrations/0004_body_fitdays.sql` (generated by drizzle-kit and hand-edited)
- Test: `tests/worker/body-import.test.ts`

**Interfaces:**
- Consumes: `ImportRow` (Task 1).
- Produces:
  - `POST /api/body/import` with body `{ rows: ImportRow[] }` (Zod, at most 2000 rows) → `{ inserted: number; enriched: number; skipped: number }`;
  - `GET /api/body` → `BodyDTO[]` with the new columns and `extras` without `raw`.
- **Migration:**
  - `ALTER TABLE … ADD COLUMN` for each new column, plus `source TEXT NOT NULL DEFAULT 'manual'` and `extras TEXT`;
  - `UPDATE body_composition SET measured_at = substr(measured_at,1,16)`;
  - delete duplicates, keeping `MIN(id)`;
  - `CREATE UNIQUE INDEX body_measured_at_uq ON body_composition(measured_at)`.
- **Inserts** are chunked so each statement has at most 100 bound parameters.

- [ ] **Step 1: Write the failing tests:**
  - `imports new rows and returns counts` → `{ inserted: 3, enriched: 0, skipped: 0 }`.
  - `re-importing the same rows changes nothing` → `{ inserted: 0, skipped: 3 }`, and the row count is unchanged.
  - `enriches a manual row within 30 min without overwriting typed values`: manual `07:05` with `weightKg: 70.9, fatPct: null`; imported `07:12` with `weightKg: 71, fatPct: 8.8, bodyScore: 85` → 1 row, `weightKg 70.9`, `fatPct 8.8`, `bodyScore 85`, `source 'fitdays'`, and `enriched: 1`.
  - `GET /api/body omits extras.raw`.
  - `PUT keeps imported columns and extras`.
  - `POST /api/body truncates seconds and rejects a duplicate minute with 409`.
- [ ] **Step 2: Run** `pnpm exec vitest run --project worker tests/worker/body-import.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration, schema, routes, and the PUT change (it sets only the 11 form fields and `note`).
- [ ] **Step 4: Run** the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): store every Fitdays field and import without duplicates`.

### Task 3: Overview contract and main-panel card

**Files:**
- Modify: `src/worker/routes/overview.ts`, `src/shared/api-types.ts`, `src/web/routes/pages.tsx` (dashboard uses the card)
- Create: `src/web/features/body/BodySummaryCard.tsx`
- Delete: `src/web/features/evolution/BodyEvolution.tsx` and its tests
- Test: `tests/worker/api.test.ts` (overview body), `tests/web/components.test.tsx`

**Interfaces:**
- Produces:
  - `OverviewDTO['body'] = { latestAt: string | null; daysSince: number | null; latest: BodySnapshot | null; previous: BodySnapshot | null }`;
  - `BodySnapshot = { weightKg: number; fatPct: number | null; subcutaneousFatPct: number | null; muscleKg: number | null; bodyScore: number | null }`;
  - `BodySummaryCard({ body }: { body: OverviewDTO['body'] })`, a whole-card `Link` to `/composicao`.

- [ ] **Step 1: Failing tests:**
  - `overview body has latest and previous snapshots`: two rows → `latest.weightKg` and `previous.weightKg` correct.
  - `BodySummaryCard shows weight, fat, subcutaneous and muscle with deltas vs previous and links to /composicao`, e.g. `71,0`, `+0,1`.
  - `BodySummaryCard without measurements shows the import invitation`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Remove `bodyDeltas` and `MAIN_BODY`/`OTHER_BODY` if they are no longer used.
- [ ] **Step 4: Run** the suite and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): compact body card on the main panel`.

### Task 4: Body analysis functions

**Files:**
- Create: `src/shared/metrics/body-analysis.ts`
- Test: `tests/shared/body-analysis.test.ts`

**Interfaces:**
- Produces:

  | Function | Behavior |
  | --- | --- |
  | `fatMass(m: BodyDTO): number \| null` | `fatMassKg` or `weight × fat% / 100` |
  | `leanMass(m: BodyDTO): number \| null` | `weight − fat mass` |
  | `baseline(rows: BodyDTO[], days: number): BodyDTO \| null` | rule above |
  | `segmentsByGap<T extends { t: string }>(pts: T[], gapDays = 60): T[][]` | splits at gaps |
  | `fatShareSentence(first: BodyDTO, last: BodyDTO): string \| null` | "Dos X kg que saíram, Y% foram gordura." (or "entraram") |
  | `recompositionSentence(rows: BodyDTO[]): string \| null` | |
  | `bodyVsTraining(rows: BodyDTO[], weeks: { weekStart: string; running: number }[], now: Date): { pairs: number; r: number \| null; sentence: string }` | |
  | `yearByYear(rows: BodyDTO[]): { year: string; n: number; w0: number; w1: number; f0: number \| null; f1: number \| null }[]` | |
  | `segmentBalance(extras: BodyExtras \| null): { arms: number; legs: number } \| null` | min/max × 100 |
  | `DIRECTION: Record<string, -1 \| 0 \| 1>` | better or worse per metric |

- `rows` are always in ascending order of `measuredAt`.

- [ ] **Step 1: Failing tests:**
  - `fatMass` with and without `fatMassKg`;
  - `baseline` picks the closest within ±21 days, never the latest, the earlier on a tie, null when none;
  - `segmentsByGap` splits at 61 days but not at 59;
  - `fatShareSentence` → "Dos 11,9 kg que saíram, 80% foram gordura." for 82,9/18,9 % → 71,0/8,8 %, and null for |Δ| < 1;
  - `recompositionSentence` present only when the rule holds;
  - `bodyVsTraining`:
    - **synthetic data with a clear negative relation** (fat falls in weeks of high km) → sentence "Nos períodos com mais km por semana, sua gordura tende a cair.", `r ≤ −0.4`;
    - **random data** → the neutral sentence;
    - **pairs > 60 days apart** are ignored, and fewer than 8 pairs gives the neutral sentence;
  - `yearByYear` groups by year;
  - `segmentBalance` returns null without segments.
- [ ] **Step 2: Run** `pnpm exec vitest run --project shared tests/shared/body-analysis.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Pearson correlation is the standard formula; with zero variance, `r` is null.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): body composition analysis (baselines, recomposition, body × training)`.

### Task 5: Import UI

**Files:**
- Create: `src/web/features/body/FitdaysImport.tsx`
- Modify: `src/web/api.ts` (`useImportBody()`: mutation `POST /api/body/import`, invalidates `['body']` and `['overview']`)
- Test: `tests/web/body-import.test.tsx`

**Interfaces:**
- Consumes: `readFitdaysFile` (Task 1), the existing `useBody()` (for the preview counts).
- Produces:
  - `FitdaysImport({ existing }: { existing: BodyDTO[] })`: a drop area plus a "Escolher arquivo" button;
  - `previewImport(rows: ImportRow[], existing: BodyDTO[]): { fresh: number; enrich: number; skip: number; from: string; to: string }`, mirroring the server rule.
- Preview text: "N medições no arquivo · X novas · E completadas · Y já registradas · Z inválidas · de dd/mm/aa a dd/mm/aa", plus an "Importar X medições" button (X = new + enriched; disabled when 0).
- After importing: "Importadas X medições."

- [ ] **Step 1: Failing tests:**
  - `previewImport counts fresh, enrich (manual within 30 min) and skip`;
  - `choosing a helper-built xls shows the preview and posts only after the click`;
  - `a PDF shows the format error and posts nothing`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): import the Fitdays export from the Composição page`.

### Task 6: Composição dashboard, top half

**Files:**
- Create in `src/web/features/body/`: `ScoreCard.tsx`, `SinceCard.tsx`, `BodyKpis.tsx`, `RecompositionChart.tsx`, `ComparisonTable.tsx`
- Modify: `src/web/routes/pages.tsx` (`BodyPage` becomes the dashboard: header with "Nova medição", which opens the existing form in the `Sheet`, and "Importar do Fitdays", which scrolls to Dados)
- Test: `tests/web/body-dashboard.test.tsx`

**Interfaces:**
- Consumes: Task 4 functions, `useBody()`, `CountUp`, `usePageFirstLoad`.
- Each component takes `rows: BodyDTO[]` (ascending) and renders nothing when its data is missing.

- [ ] **Step 1: Failing tests** with synthetic rows:
  - `ScoreCard hidden when no bodyScore`;
  - `SinceCard shows first → last weight and the fat-share sentence`;
  - `BodyKpis shows vs anterior / 3 meses / 1 ano with — when there is no baseline`;
  - `ComparisonTable colors fat drop as good (class good) and muscle drop as bad`;
  - `RecompositionChart renders one area group per gap segment` (counted via `data-testid="recomp-seg"`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, following the preview's layout, period selector (1A / 2A / Tudo) and the animation classes.
- [ ] **Step 4: Run** the suite and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): Composição dashboard — score, since, KPIs, recomposition, comparison`.

### Task 7: Composição dashboard, bottom half

**Files:**
- Create in `src/web/features/body/`: `BodyVsTraining.tsx`, `Segments.tsx`, `YearByYear.tsx`, `ReferenceRanges.tsx`, `BodyData.tsx` (import + history table, latest 20 plus "ver todas", edit and delete)
- Modify: `src/web/routes/pages.tsx`; `src/web/api.ts` (`useAnalysis('1y','running')` is reused)
- Test: `tests/web/body-dashboard.test.tsx`

- [ ] **Step 1: Failing tests:**
  - `BodyVsTraining shows the computed sentence`;
  - `Segments hidden when the latest row has no segments; shows balance 100% for equal arms`;
  - `YearByYear lists one row per year`;
  - `ReferenceRanges lists only metrics with a range`;
  - `BodyData shows the latest 20 and "ver todas" reveals the rest`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, following the preview.
- [ ] **Step 4: Run** the suite and typecheck. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): Composição dashboard — body × training, segments, years, ranges, data`.

### Task 8: Real import and visual check

- [ ] **Step 1:** Apply migration 0004 locally (`wrangler d1 migrations apply sports-db --local`) and restart the preview.
- [ ] **Step 2:** In the browser, import `Z:\Fitdays-Ale.csv`.
  - Expect the preview "167 medições no arquivo · 167 novas"; import; then a second preview gives "0 novas · 167 já registradas".
  - The file stays where it is: it is never copied into the repo.
- [ ] **Step 3:** Screenshots at 1440 and 375 px of `/` and `/composicao`.
  - Check against the preview.
  - `scrollWidth ≤ 375`.
  - Sections without data are hidden.
- [ ] **Step 4:** Run `pnpm test` and `pnpm typecheck`. Expected: all pass. Fix anything in the owning task's files, with a test.
