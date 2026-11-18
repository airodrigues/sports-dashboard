# Fitdays import and Composição dashboard — design

**Status:** waiting for approval · **Date:** 18/11/2026 · **Base:** branch `feat/sports-dashboard` (Zonas look already applied)

## Why

The owner weighs himself about once a week on a Relaxmedic Bodyscan Pro scale with the **Fitdays** app.
Today the dashboard takes body composition only by typing 11 fields. Fitdays offers an export,
"all" or one measurement. The owner exported everything and from now on will import one at a time.
He wants:

1. Importing to work **always as if it were the full file**: re-importing never duplicates.
2. **Every piece of information stored**, not just the 11 fields.
3. The most important metrics in a highlighted card on the main panel: weight, fat %, subcutaneous fat and muscle.
4. Tapping it opens a body composition dashboard with all the information, good-looking animated charts
   and **comparisons between the metrics that matter**.

He chose approach A (the Composição page becomes the dashboard) and approved the real-data preview.

## Goals, non-goals and anti-goals

- **Goals:** import the Fitdays export with no duplicates, preview before writing and nothing lost. Turn `/composicao` into the
  analysis dashboard from the approved preview. Add a compact card to the main panel. Animations follow the Zonas rules.
- **Non-goals:**
  - reading the PDF report (it is a raster image; needs OCR or vision, maybe later);
  - heart rate from Fitdays (the column always comes empty);
  - history charts per segment (only the latest measurement in this version);
  - automatic sync with Fitdays (it has no API; no Garmin integration).
- **Anti-goals:**
  - a re-import that duplicates or overwrites a measurement silently;
  - losing columns from the file;
  - a computed sentence ("insight") claiming a pattern the data does not show;
  - a chart that joins points across long gaps as if there were data;
  - committing the owner's real data to the repository (tests use synthetic data).

## What the file really is (checked on the real export)

- **Format:**
  - "Fitdays-Ale.csv" is in fact **legacy Excel (.xls, BIFF8 inside an OLE2 container)**, written by "Java Excel API v2.6.3", with a `.csv` extension.
  - One sheet; row 0 is the header; 43 columns; 167 measurements, from 04/11/2020 to 13/11/2026.
  - Ascending order, no repeated timestamps.
  - Every cell is text (SST + LABELSST records).
- **Value formats:**

  | Example | Meaning |
  | --- | --- |
  | `12:01 04/11/2020` | time and date (`HH:mm dd/MM/yyyy`, local time) |
  | `82.9kg`, `18.9%`, `1902.0kcal`, `27.7`, `9.7kg/m²` | number with optional unit |
  | `71.0(56.0-75.7)kg` | value plus normal range |
  | `0.1kg/19.4%/Baixo` | segment: kg / % of standard / label |
  | `260.3/227.6` | impedance at 20 kHz / 100 kHz |
  | `- -` or `-` | missing |

- **Header (43 columns, in order):**
  - Data, Peso, IMC, Gordura corporal, Gordura subcutânea, Frequência cardíaca, Índice de coração,
    Gordura visceral, Água corporal, Massa Musc.  Esquelética (two spaces), Massa Muscular, Massa Óssea, Proteína, TMB,
    Idade Metabólica, Massa gorda, Teor de umidade, Músculo esquelético, Taxa muscular, Massa protéica, Obesidade,
    Massa Livre de Gordura, ASMI, Pontuação corporal, Peso-alvo recomendado, Controle de peso, Controle de gordura,
    Controle muscular;
  - 5 × "Análise de gordura segmentar" (Right Arm, Left Arm, Trunk, Right Leg, Left Leg);
  - 5 × "Equilíbrio muscular" (same order);
  - 5 × "Impedância bioelétrica" (same order).
- **Coverage over time:**
  - Columns from Massa gorda onwards, the segments and the score exist only from 25/11/2024 (53 rows).
  - Before that they come as `- -`.
  - There are gaps of up to 13 months (2022 with no measurement).

## Approaches considered (UI)

1. **A: Composição becomes the dashboard (chosen).** Analysis at the top; import, manual entry and history in a "Dados" section at the end.
2. B: a new analysis-only page, keeping Composição for data entry. One more screen, with import and analysis apart.
3. C: expand the main panel card in place. Not enough room for the charts.

## What was decided

### Import (in the browser)

- **Button:** "Importar do Fitdays" on the Composição page, in the header and in the Dados section with a drag-and-drop area.
  It accepts `.csv`, `.xls` and `.txt`.
- **Built-in reader, no dependency:**
  - OLE2 (FAT/DIFAT, directory, `Workbook` stream) and BIFF8 (SST with CONTINUE, LABELSST, LABEL, NUMBER, RK/MULRK).
  - If the file is not OLE2 (signature `D0 CF 11 E0`), it is read as **real CSV**, with `,` or `;` as separator and optional quotes, with the same header names.
  - Columns are identified **by header name**, not by position; unknown columns go into the raw blob.
  - A file without the "Data" and "Peso" columns is rejected with a clear message.
- **Row normalization:**
  - the timestamp becomes `measured_at = yyyy-MM-ddTHH:mm`, local time with no timezone, as the app already uses;
  - numbers are kept without the unit;
  - ranges, segments and impedance are split into their parts;
  - `- -` becomes null;
  - a row with no valid date or weight is counted as "invalid" and ignored.
- **Preview before writing:** "N medições no arquivo · X novas · Y já registradas · Z inválidas · de dd/mm/aa a dd/mm/aa",
  plus an "Importar X medições" button. Nothing is written without the click.
- **No duplicates:**
  - The key is `measured_at` at minute precision.
  - Any existing measurement with the same `measured_at` (imported or manual) is **skipped**, never overwritten.
  - Re-importing the full file gives "0 novas".
- **Endpoint:**
  - `POST /api/body/import` with `{ rows: ImportRow[] }`, validated with Zod;
  - inserts only `measured_at` values that do not exist yet, in chunks that respect D1's bound-parameter limit;
  - returns `{ inserted, skipped }` and invalidates the `body` and `overview` queries.
- **The original file is not sent:** only the normalized rows go to the server.

### Storage (migration `0003`)

- **New `body_composition` columns:**

  | Column | Source in the file |
  | --- | --- |
  | `subcutaneous_fat_pct` | Gordura subcutânea |
  | `fat_mass_kg` | Massa gorda |
  | `fat_free_mass_kg` | Massa Livre de Gordura |
  | `skeletal_muscle_kg` | Músculo esquelético |
  | `muscle_rate_pct` | Taxa muscular |
  | `protein_mass_kg` | Massa protéica |
  | `water_kg` | Teor de umidade |
  | `asmi` | ASMI |
  | `body_score` | Pontuação corporal |
  | `obesity_pct` | Obesidade |
  | `target_weight_kg` | Peso-alvo recomendado |
  | `weight_control_kg` | Controle de peso |
  | `fat_control_kg` | Controle de gordura |
  | `muscle_control_kg` | Controle muscular |
  | `source` | `'manual'` or `'fitdays'`, default `'manual'` |
  | `extras` | JSON, below |

- **`extras`:**
  - `ranges`: `{ field: [lo, hi] }` for every value that has a range;
  - `fatSegments` and `muscleSegments`: `{ rightArm, leftArm, trunk, rightLeg, leftLeg }: { kg, pct, label }`;
  - `impedance`: `{ part: { z20, z100 } }`;
  - `heartRate` and `heartIndex`, if they ever come;
  - `raw`: `{ header: cellText }` with **the whole original row**, so nothing is lost.
- **Mapping to the existing fields:**
  - Peso → `weight_kg`; Gordura corporal → `fat_pct`; Gordura visceral → `visceral_fat`; IMC → `bmi`;
  - Massa Muscular → `muscle_kg`; Massa Óssea → `bone_kg`; TMB → `bmr_kcal`; Idade Metabólica → `body_age`;
  - Água corporal → `water_pct`; Massa Musc. Esquelética → `skeletal_muscle_pct`; Proteína → `protein_pct`.
- **A unique index on `measured_at`.** Manual duplicates already in the database, if any, are kept; the index is created only
  after the migration checks them. The builder decides how to handle a conflict there; it should not happen, since the owner has only test data.
- **Manual editing (PUT)** of an imported row changes only the 11 form fields and **keeps** the new columns and `extras`.
  Today's PUT clears every field that was not sent; that must change.

### Main panel

- The current "Composição corporal" card (table with deltas) becomes the **compact card** from the preview:
  - weight, fat %, subcutaneous fat and muscle mass, each with "vs anterior";
  - the score in the footer;
  - "última há N dias" in the corner.
- The whole card is a link to `/composicao`, using the router's `Link` (no full reload).
- With no measurement it shows the current invitation, with the button leading to import or register.

### Composição dashboard (`/composicao`), in the order of the approved preview

1. **Header:**
   - title, plus "Última medição em … às … · N medições desde …";
   - buttons "Nova medição" (opens the current form in the existing `Sheet`) and "Importar do Fitdays".
2. **Score:** ring with the zone gradient, value/100, delta vs 1 year, plus body age, visceral and BMR.
   It only appears when there is a score.
3. **"Desde <primeira medição>":**
   - weight, fat % and lean mass from the first to the last;
   - the computed sentence about the share of the weight change that was fat (rule below).
4. **4 KPIs** (weight, fat %, subcutaneous, muscle mass):
   - value;
   - deltas vs previous, 3 months and 1 year (the closest measurement within ±21 days; "—" when there is none);
   - a 12-month sparkline.
5. **Recomposição:**
   - area of lean mass and fat mass stacked from zero, plus the total weight line;
   - selector 1A / 2A / Tudo (default Tudo);
   - **gaps over 60 days break the area and the line**.
6. **Comparação:**
   - table of the current value vs previous, 3 months and 1 year, for weight, fat %, subcutaneous, muscle mass, lean mass, visceral and water %;
   - colors by "better/worse" per metric: lower is better for fat, subcutaneous, visceral, fat mass and body age;
     higher is better for muscle, lean mass, water, skeletal muscle and score;
     weight and BMR neutral.
7. **Corpo × treino:**
   - two charts on the same time axis covering the last 12 months: fat % (line with points) above,
     weekly running km from Garmin (bars, `GET /api/analysis?period=1y`) below;
   - the sentence follows the rule below.
8. **Segmentos (latest measurement):**
   - figure colored by % of standard (above / standard / below);
   - right/left balance for arms and legs (min/max × 100 %);
   - fat per segment.
   - It only appears when the latest measurement has segments.
9. **Ano a ano:** weight at the start → end of each year (dumbbell), plus a table with measurements, weight and fat % per year.
10. **Faixas de referência:** each metric that has a range in the latest measurement, with a marker inside the normal range.
11. **Dados:**
    - the drop area and the import preview;
    - history table (date, weight, fat, subcutaneous, muscle, score; edit and delete as today), the latest 20 plus "ver todas".
    - The manual form keeps the 11 fields.

### Calculations

- **Fat mass** = `fat_mass_kg`, or `weight × fat% / 100` when it is missing (before 11/2024).
- **Lean mass** = `weight − fat mass`.
- **Share of the change that was fat:** shown only when |Δweight| ≥ 1 kg and both ends have fat mass.
  Text: "Dos X kg que saíram/entraram, Y% foram gordura."
- **Recomposition:** in the last 6 months, |Δweight| ≤ 1 kg and Δmuscle mass ≥ +0.5 kg.
  The sentence "massa muscular subindo com peso estável — recomposição" appears only then.
- **Corpo × treino:**
  - for each pair of consecutive measurements in the last 12 months, Δfat% against the average weekly running km in between;
  - with ≥ 8 pairs and Pearson r ≤ −0.4: "Nos períodos com mais km por semana, sua gordura tende a cair.";
  - with r ≥ +0.4, the same sentence with "subir";
  - otherwise a neutral line: "Os dois gráficos dividem o mesmo eixo de tempo para comparar períodos."
- Everything is computed **in the browser** from `GET /api/body` (all rows, about 170 today, a few KB) and the
  Garmin weekly volume. `GET /api/body` starts returning the new columns and `extras`.

### Look and motion

- Zonas tokens and components (Tile with the gradient line, CountUp, `usePageFirstLoad('body', ready)`, `.stagger`).
- **Series colors:** lean mass `--color-z2`; fat mass `--color-z5`; fat % line `--color-accent`; km bars with the z2 → z5 gradient.
- **Data charts:** colors only from the validated tokens; the zone gradient is decoration.
- **Animations:** sequential entry, count-up, lines drawing, bars growing, ring and range markers filling; only on the first load.
  Reduced motion turns everything off.
- **Mobile at 375 px:** sections stack and the tables scroll inside the card.

## Answers to the builder check

- **The approved preview:** `.superpowers/brainstorm/1954-1795043238/content/body-dashboard-v2.html` (git-ignored).
  It contains the owner's real data and **must not be copied into the repository**. Read it locally to follow the layout,
  the segment figure, the ring, the dumbbell chart and the range bars. It uses hand-written SVG; the builder may switch to Recharts.
- **Existing manual measurements:** neither the local nor the production database has real measurements; local is empty and nothing has been deployed.
  - The migration normalizes `measured_at` to minute precision (`substr(measured_at,1,16)`).
  - It removes exact duplicates, keeping the smallest `id`.
  - Then it creates the unique index.
  - Zod accepts `:ss` and truncates to minutes.
- **Import matching a manual row (my call):**
  - A **manual** row (`source='manual'`) within **±30 min** of an imported measurement is treated as the same weigh-in.
  - The import **enriches** that row: it fills the 11 fields that are null, plus all the new columns and `extras`, and sets `source='fitdays'`.
    It never changes a value that is already filled.
  - In the preview this is counted as "X completadas".
  - An already-imported row with the same `measured_at` is skipped.
- **Overview contract (my call):** `OverviewDTO.body` becomes `{ latestAt, daysSince, latest: { weightKg, fatPct, subcutaneousFatPct, muscleKg, bodyScore },
  previous: same fields | null }`. The old `main/others` and the `BodyEvolution` table are removed. The Composição page no longer uses them, since it computes everything from `/api/body`.
- **Size of `GET /api/body`:** the list returns every column and `extras` **without** `raw`.
  `raw` is only stored, for fidelity and future reprocessing, with no endpoint in this version.
- **Corpo × treino rule (my call):**
  - Pairs are consecutive measurements with both ends in the last 12 months and **at most 60 days apart**.
  - The average km is the mean of weekly running volume (`/api/analysis?period=1y&sport=running`) over the weeks whose `weekStart` falls in `[tᵢ, tᵢ₊₁)`.
  - Whole weeks, no pro-rating; a pair with no week is dropped.
  - Pearson correlation on the remaining pairs.
- **3-month and 1-year baselines (my call):** the measurement closest to `latest − 91` or `− 365` days within ±21 days.
  The latest measurement itself is excluded; a tie goes to the earlier one; none gives "—". "vs anterior" is the measurement just before the latest.

## Left to the builder

- **Chart implementation:** Recharts or hand-written SVG, per chart, as long as it looks like the preview.
- Visual details of the segment figure, exact spacing, sizes per breakpoint.
- How to split the parser into modules.
- How to build the **synthetic** test fixture: a `.xls` generated by a test helper, or a small binary committed with invented data. It must not contain the owner's data.
- Chunk size for the import inserts.
- Messages for the error states (corrupt file, wrong format, network failure on import).

## Done when

- Importing the real file: preview "167 novas"; importing gives 167; importing again gives "0 novas · 167 já registradas".
- Exporting a single measurement and importing it inserts only it (or "0 novas" if it already exists).
- No column of the file is lost: `extras.raw` reproduces the row.
- The main panel shows the compact card, and tapping it opens `/composicao` with the sections above.
- The computed sentences follow the rules (tested with synthetic data where the pattern exists and where it does not).
- 375 px with no horizontal scroll; reduced motion respected; tests and typecheck pass.
