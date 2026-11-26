# Visual Zonas 2 em todo o app — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, per the owner's global rules). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the whole Sports app on the Zonas 2 skin, variant B (gradient hero, one colored tile per metric, softer Gelo), and show the daily steps on the Painel.

**Architecture:** Token values change in place in `packages/ui/src/styles/tokens.css`; `Tile` gains `tone` and `hero`; each screen is then restyled in its own phase on branch `feat/zonas-2`. Steps come from `daily_metrics.steps` through a pure summary function and a new `vitals.steps` field on `/api/overview`.

**Tech Stack:** React 19, Tailwind CSS 4 (`@theme`), TanStack Router/Query, Hono on Cloudflare Workers + D1 (Drizzle), Vitest (projects `worker`, `shared`, `web`), lucide-react.

**Spec:** `docs/superpowers/specs/2026-11-26-visual-zonas-2-design.md`. Token values: `docs/superpowers/specs/2026-11-26-visual-zonas-2-tokens.json` (each `value` is `{dark, light}` or one string for both; `{name}` is an alias).

## Global Constraints

- Work on branch `feat/zonas-2`. Commit only when the owner authorizes it; never push or merge unasked.
- Before each commit, in `apps/sports`: `pnpm test` and `pnpm typecheck` both pass. For the red/green loop use `pnpm vitest run --project <web|shared|worker> <file>`.
- Test first: write the test, see it fail, implement, see it pass. Test data is synthetic. Never commit, log or display real owner data, `.dev.vars` or the Garmin key.
- Every visible change is checked in the browser preview before the task is called done: dark and Gelo, desktop and 375 px, no horizontal scroll.
- Files end lines with LF.
- No text below 4.5:1 in either theme. Category colors `cat1`…`cat8`, `cat-other` do not change value or meaning.
- No tile in Financeiro gets `tone`. At most one hero per screen (per tab in Financeiro).
- No content removed from any screen. UI copy is Brazilian Portuguese, sentence case, no exclamation marks.
- Existing token names stay (`--color-*`, `--radius-tile`, `--radius-control`).
- Everything animated still stops under `prefers-reduced-motion`.

## Review Focus

1. **Cached overview from the previous version** (the query cache is persisted for the PWA): `vitals.steps` is `undefined` → the Painel renders, the Passos tile shows "—". Test in Task 5.
2. **No steps row for today yet** (before the first sync of the day) → "—" and "Sem leitura de hoje."; the seven bars still show the previous days. Test in Task 5.
3. **A long amount in a compact hero** ("R$ 123.456,78" at 44 px in a 3-column tile) → wraps or shrinks, never overflows the tile. Browser check in Task 8 with a synthetic import.
4. **Negative "Sobrou" inside the hero** → the minus sign is in the text; no status color class inside the hero. Test in Task 8.
5. **A long race name in the hero band at 375 px** → wraps, ring stacks above the numbers, no horizontal scroll. Browser check in Task 6.

---

## File structure

| File | Responsibility |
|---|---|
| `packages/ui/src/styles/tokens.css` | Token values, zone gradient from tokens, `.tile-tone`, `.tone-*`, `.tile-hero`, `.hero-band`, number and title size classes |
| `packages/ui/src/components/tile.tsx` | `tone`, `hero` props |
| `packages/ui/src/components/button.tsx` | `size`, `icon` props, themed hover |
| `packages/ui/src/components/field.tsx` | `error` prop |
| `packages/ui/src/components/badge.tsx` (new) | Status pill |
| `packages/ui/src/components/hero-band.tsx` (new) | Gradient band used inside a neutral tile |
| `apps/sports/src/shared/metrics/steps.ts` (new) | `stepsSummary` |
| `apps/sports/src/web/features/vitals/StepsCard.tsx` (new) | Passos tile |
| `apps/sports/tests/web/ui.test.tsx` (new) | Tests for the `@hub/ui` components |
| `apps/sports/tests/shared/steps.test.ts` (new) | Tests for `stepsSummary` |

---

## Phase 0 — Base

### Task 1: Tokens

**Files:**
- Modify: `packages/ui/src/styles/tokens.css`
- Test: `apps/sports/tests/web/theme.test.ts`

**Interfaces:**
- Produces (CSS custom properties, all later tasks rely on them): every token in the tokens JSON as `--<name>`; `--zone-stops`; `--gradient-zones`; classes `.tile-tone`, `.tone-blue|green|amber|violet|pink|calm`, `.tile-hero`, `.hero-band`, `.num-hero`, `.num-tone`, `.num-kpi`, `.page-title`.

- [ ] **Step 1: Rewrite the palette tests in `theme.test.ts`.** Add a helper `resolve(name, block)` that returns the token from `block` and falls back to the `@theme` block (tokens equal in both themes are declared once). Replace the three v1 assertions that no longer hold and add the new ones:

```ts
const GROUNDS = ['--color-bg', '--color-surface', '--color-raised'];
const TEXT = ['--color-ink', '--color-ink-2', '--color-ink-3', '--color-accent', '--color-good-ink', '--color-warn-ink', '--color-bad-ink', '--color-calm-ink'];

it('softens Gelo', () => {
  expect(token('--color-bg', light)).toBe('#d2d8df');
  expect(token('--color-surface', light)).toBe('#e4e8ec');
  expect(token('--color-raised', light)).toBe('#dbe0e6');
});
it('keeps every text token at 4.5:1 on the three grounds, in both themes', () => {
  for (const block of [theme, light]) for (const t of TEXT) for (const g of GROUNDS)
    expect(contrast(resolve(t, block), resolve(g, block)), `${t} on ${g}`).toBeGreaterThanOrEqual(4.5);
});
it('builds the zone gradient from tokens and drops the tile line and the purple brand', () => {
  expect(css).toMatch(/--zone-stops:\s*var\(--color-z2\),\s*var\(--color-z3\) 35%,\s*var\(--color-zone-amber\) 68%,\s*var\(--color-z5\)/);
  expect(css).toMatch(/--gradient-zones:\s*linear-gradient\(90deg,\s*var\(--zone-stops\)\)/);
  expect(css).not.toMatch(/\.tile::before/);
  expect(css).not.toMatch(/--gradient-brand/);
});
it('keeps the focus ring at 3:1 and the hero ink at 4.5:1 on every zone stop', () => {
  for (const block of [theme, light]) for (const g of GROUNDS) expect(contrast(resolve('--color-focus', block), resolve(g, block))).toBeGreaterThanOrEqual(3);
  for (const z of ['--color-z2', '--color-z3', '--color-zone-amber', '--color-z5']) expect(contrast(token('--color-on-zones'), token(z))).toBeGreaterThanOrEqual(4.5);
});
it('keeps status text at 4.5:1 on every colored tile, in both themes', () => {
  // wash = mix% of the tone over --color-surface; mix read from .tile-tone / .tone-* (dark) and the [data-theme='light'] overrides
  for (const themeName of ['dark', 'light'] as const) for (const tone of TONES) for (const ink of ['--color-ink-2', '--color-good-ink', '--color-warn-ink', '--color-bad-ink', '--color-calm-ink'])
    expect(contrast(inkOf(ink, themeName), wash(tone, themeName)), `${ink} on ${tone} (${themeName})`).toBeGreaterThanOrEqual(4.5);
});
```

`TONES = ['blue','green','amber','violet','pink','calm']`; `wash(tone, theme)` parses `.tone-<tone> { --tone: var(--color-…) }` and `--tone-mix` and blends in sRGB channel by channel. Keep the existing stagger, reduced-motion and track tests. The old "never pure white" check on the whole Gelo block goes away with the assertion it lived in (`--color-on-accent` is `#ffffff` in Gelo by design); "softens Gelo" pins the three surfaces instead.

- [ ] **Step 2: Run it and see it fail.** `pnpm vitest run --project web tests/web/theme.test.ts` → FAIL (Gelo values, missing tokens).

- [ ] **Step 3: Update `tokens.css`.**
  - `@theme` and `[data-theme='light']`: every value from the tokens JSON (colors as 6-digit hex; the alpha ones `line`, `line-strong`, `track`, `*-tint` as 8-digit hex; an alias `{color-x}` as `var(--color-x)`; a token whose two themes are equal declared once, in `@theme`), plus `--radius-dot: 4px; --radius-chip: 8px; --radius-pill: 999px`, `--shadow-overlay`, `--shadow-glow`.
  - `:root`: `--zone-stops` and `--gradient-zones` as in the test; durations `--dur-enter: .7s; --dur-fill: 1.2s; --dur-draw: 1.4s; --stagger: 60ms` used by the existing `.anim-*` rules; remove `--gradient-brand`.
  - Body glows: `rgb(224 69 123 / 0.30)` and `rgb(76 141 246 / 0.32)` dark; `0.18` and `0.20` in Gelo.
  - Remove `.tile::before`. `:focus-visible` uses `--color-focus`.
  - Colored tile: `.tile-tone { --tone-mix: 18%; background: color-mix(in srgb, var(--tone) var(--tone-mix), var(--color-surface)); border-color: color-mix(in srgb, var(--tone) 36%, transparent); }`. Tones: `blue → --color-z2`, `green → --color-z3`, `amber → --color-battery-from`, `violet → --color-other`, `pink → --color-accent`, `calm → --color-calm`. `.tone-amber { --tone-mix: 15%; }` and `[data-theme='light'] .tone-amber { --tone-mix: 18%; }`.
  - Hero: `.tile-hero, .hero-band { background: linear-gradient(120deg, var(--zone-stops)); color: var(--color-on-zones); border: 0; }`.
  - Sizes (mobile first, `@media (width >= 64rem)` for desktop): `.num-hero` 52 → 72 px, line-height .85; `.num-tone` 44 → 60 px, line-height .9; `.num-kpi` 34 → 44 px, line-height 1, weight 800, letter-spacing -0.02em; `.page-title` 40 → 64 px, line-height .95, weight 800, letter-spacing -0.04em.

- [ ] **Step 4: Run the test and see it pass.** Same command → PASS.

- [ ] **Step 5: Full check and browser.** `pnpm test && pnpm typecheck` (expect `pwa.test.ts` and `theme-switch.test.tsx` to still pass; they are updated in Task 2). Open the preview: every screen in the new palette, both themes.

- [ ] **Step 6: Commit (with the owner's authorization).** `feat(ui): Zonas 2 tokens`

### Task 2: One gradient, status inks, browser bar color

**Files:**
- Modify: `apps/sports/src/web/features/charts.tsx`, `features/race/RaceRing.tsx`, `features/body/ScoreCard.tsx`, `auth/pulse/PulseScene.tsx`, `lib/theme.ts`, `apps/sports/index.html`, and the 15 files that use `text-good|warn|bad|calm`
- Test: `apps/sports/tests/web/components.test.tsx`, `tests/web/theme-switch.test.tsx`, `tests/web/lib.test.ts`

**Interfaces:**
- Produces: `ZONE_STOPS` in `charts.tsx` becomes `readonly [offset: string, color: string][]` with colors `'var(--color-z2)'`, `'var(--color-z3)'`, `'var(--color-zone-amber)'`, `'var(--color-z5)'` (same offsets); every SVG gradient in the app reads it.

- [ ] **Step 1: Tests.** In `components.test.tsx` → `chart styling`: the four stops are the four `var(--color-…)` strings, bottom to top. In `theme-switch.test.tsx`: the Gelo `theme-color` is `#d2d8df`. Add to `tests/web/lib.test.ts`:

```ts
// root = apps/sports; both tests share the list
const files = globSync('src/web/**/*.tsx', { cwd: root }).concat(globSync('../../packages/ui/src/**/*.tsx', { cwd: root }));
it('no component writes status text with a mark color', () => {
  for (const f of files) expect(readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/\btext-(good|warn|bad|calm)(?![-\w])/);
});
it('no component hard-codes a zone gradient stop', () => {
  for (const f of files) expect(readFileSync(path.join(root, f), 'utf8'), f).not.toMatch(/#4c8df6|#2ead6b|#e6a23c|#e0457b/i);
});
```

- [ ] **Step 2: See them fail.** `pnpm vitest run --project web tests/web/lib.test.ts tests/web/components.test.tsx tests/web/theme-switch.test.tsx`
- [ ] **Step 3: Implement.** Replace each `text-good|warn|bad|calm` class with `text-good-ink|warn-ink|bad-ink|calm-ink` (background and border uses such as `bg-good`, `border-bad/40` stay). Point the four hand-written gradients at `ZONE_STOPS` (SVG stops take the color through `style={{ stopColor }}`; the three.js scene reads the computed token values once at mount). Sleep stages and the Body Battery bar in `Vitals.tsx` use `var(--color-sleep-*)` and `var(--color-battery-from/to)`. `BAR.light` and the inline script in `index.html`: `#d2d8df`.
- [ ] **Step 4: See them pass**, then `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser:** login scene, race ring, score ring and volume bars still show the gradient in both themes.
- [ ] **Step 6: Commit (authorized).** `refactor(sports): one zone gradient, status inks`

### Task 3: `@hub/ui` components

**Files:**
- Modify: `packages/ui/src/components/tile.tsx`, `button.tsx`, `field.tsx`, `sheet.tsx`, `skeleton.tsx`, `segmented.tsx`, `packages/ui/src/index.ts`
- Create: `packages/ui/src/components/badge.tsx`, `packages/ui/src/components/hero-band.tsx`
- Test: `apps/sports/tests/web/ui.test.tsx` (new)

**Interfaces:**
- Produces:
  - `type Tone = 'blue' | 'green' | 'amber' | 'violet' | 'pink' | 'calm'` (exported)
  - `Tile({ title?, aside?, tone?: Tone, hero?: boolean, className?, children, ...rest })` → root `<section>` has class `tile`, plus `tile-tone tone-<tone>` or `tile-hero`. `tone` and `hero` together: `hero` wins.
  - `HeroBand({ className?, children })` → `<div class="hero-band">` that bleeds to the tile's edges (negative margin equal to the tile padding, top corners `--radius-tile`).
  - `Button({ variant?: 'primary' | 'ghost' | 'danger', size?: 'sm' | 'md' | 'lg', icon?: boolean, ... })` → heights 40 / 44 / 48 px; `icon` makes a 40 px square and requires `aria-label`.
  - `Field({ ..., error?: string })` → `aria-invalid`, the message in a `role="alert"` element linked by `aria-describedby`; replaces `hint` while present.
  - `Badge({ tone?: 'good' | 'warn' | 'bad' | 'calm' | 'neutral', children })` → pill with a 6 px dot.

- [ ] **Step 1: Write `tests/web/ui.test.tsx`.**

```tsx
it('Tile marks a colored tile and a hero', () => {
  const { container, rerender } = render(<Tile title="Passos" tone="blue">x</Tile>);
  expect(container.firstChild).toHaveClass('tile', 'tile-tone', 'tone-blue');
  rerender(<Tile title="Prova" hero tone="blue">x</Tile>);
  expect(container.firstChild).toHaveClass('tile-hero');
  expect(container.firstChild).not.toHaveClass('tile-tone');
});
it('a hero never carries a text color class of its own', () => {
  const { container } = render(<Tile title="Prova" aside="6 de jan." hero>x</Tile>);
  expect(container.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)/);
});
it('Button has three heights and an icon form', () => {
  render(<><Button size="sm">a</Button><Button>b</Button><Button size="lg">c</Button><Button icon aria-label="Tema">i</Button></>);
  expect(screen.getByText('a')).toHaveClass('min-h-10');
  expect(screen.getByText('b')).toHaveClass('min-h-11');
  expect(screen.getByText('c')).toHaveClass('min-h-12');
  expect(screen.getByRole('button', { name: 'Tema' })).toHaveClass('size-10');
});
it('the primary button hovers with the theme token, not white', () => {
  render(<Button variant="primary">ok</Button>);
  expect(screen.getByText('ok').className).toContain('hover:bg-ink-hover');
  expect(screen.getByText('ok').className).not.toContain('hover:bg-white');
});
it('Field shows an error in place of the hint and flags the input', () => {
  render(<Field label="Tempo alvo" hint="h:mm:ss" error="Os minutos vão de 00 a 59." />);
  expect(screen.getByLabelText('Tempo alvo')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('alert')).toHaveTextContent('Os minutos vão de 00 a 59.');
  expect(screen.queryByText('h:mm:ss')).toBeNull();
});
it('Badge writes status with the ink token on the tint', () => {
  render(<Badge tone="warn">Bom para treinar</Badge>);
  expect(screen.getByText('Bom para treinar')).toHaveClass('bg-warn-tint', 'text-warn-ink');
});
```

- [ ] **Step 2: See it fail.** `pnpm vitest run --project web tests/web/ui.test.tsx`
- [ ] **Step 3: Implement** the components to the interfaces above. `Tile` header: `h2` in `text-ink`, aside in `text-ink-2`, both dropped to inherited color when `hero`. `Sheet`: `shadow-[var(--shadow-overlay)]`. `Skeleton` and the `Segmented` option: `rounded-[var(--radius-chip)]`; the selected segment `text-on-ink`. Export `Badge`, `HeroBand`, `Tone` from `index.ts`.
- [ ] **Step 4: See it pass**, then `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Commit (authorized).** `feat(ui): tile tone and hero, button sizes, field error, badge`

### Task 4: Frame

**Files:**
- Modify: `apps/sports/src/web/shell/AppShell.tsx`, `features/topbar/TopBar.tsx`, `features/topbar/KeyBanner.tsx`, `features/settings/ThemeChoice.tsx`, `features/weather/Weather.tsx` (the `BADGE` map), `routes/pages.tsx` (the three `h1`)
- Test: `apps/sports/tests/web/shell.test.tsx`, `tests/web/components.test.tsx`

**Interfaces:**
- Consumes: `Button` sizes, `Badge`, `.page-title` (Tasks 1, 3).

- [ ] **Step 1: Tests.** In `shell.test.tsx` → `AppShell`:

```tsx
const bottom = screen.getAllByRole('navigation', { name: 'Seções' })[1]!;
expect(within(bottom).getByRole('link', { name: 'Ajustes' })).toBeInTheDocument();
expect(screen.getAllByRole('link', { name: 'Configurações' })).toHaveLength(1);   // sidebar only
expect(container.querySelector('[data-brand-mark]')).not.toBeNull();
expect(container.innerHTML).not.toMatch(/gradient-brand|inset_3px/);
```

In `components.test.tsx` → `TopBar`: the sync button has class `bg-ink`; the page heading has class `page-title`. → `KeyBanner`: both banners render a `Badge`-style element with `text-warn-ink` / `text-bad-ink`.

- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.**
  - Brand mark: `data-brand-mark`, `background: linear-gradient(135deg, var(--zone-stops))`, icon `text-on-zones`, `rounded-[var(--radius-chip)]`.
  - Sidebar active link: `[&.active]:bg-ink [&.active]:text-on-ink [&.active]:font-semibold` (no inset bar). Bottom bar unchanged except the last section's label: "Ajustes".
  - `SyncButton`: `<Button variant="primary" size="sm">`. `ThemeToggle` (icon variant): `<Button icon>`.
  - Weather `BADGE`, `KeyBanner` and the `SyncPill` text use `Badge` tones in place of the hand-written border + `/10` background classes. The `SyncPill` dot keeps `anim-ping bg-good`.
  - The `h1` of Painel (`TopBar`), Composição and Financeiro use `page-title`.
- [ ] **Step 4: See them pass**, `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser:** sidebar, bottom bar at 375 px (six items, no overflow), top bar, both themes.
- [ ] **Step 6: Commit (authorized).** `feat(sports): Zonas 2 frame`

---

## Phase 1 — Painel

### Task 5: Steps

**Files:**
- Create: `apps/sports/src/shared/metrics/steps.ts`, `apps/sports/src/web/features/vitals/StepsCard.tsx`
- Modify: `apps/sports/src/shared/api-types.ts`, `apps/sports/src/worker/routes/overview.ts`
- Test: `apps/sports/tests/shared/steps.test.ts` (new), `tests/worker/api.test.ts`, `tests/web/components.test.tsx`

**Interfaces:**
- Produces:
  - `type StepsSummary = { today: number | null; avg7d: number | null; series7d: { date: string; value: number | null }[] }`
  - `stepsSummary(rows: { date: string; steps: number | null }[], today: string): StepsSummary`
  - `OverviewDTO['vitals']['steps']: StepsSummary`
  - `StepsCard({ steps }: { steps: StepsSummary | undefined })`

- [ ] **Step 1: `tests/shared/steps.test.ts`.**

```ts
const rows = [
  { date: '2026-11-18', steps: 6990 }, { date: '2026-11-19', steps: 5210 }, { date: '2026-11-20', steps: 11380 },
  { date: '2026-11-21', steps: 7620 }, { date: '2026-11-22', steps: 8650 }, { date: '2026-11-23', steps: null },
  { date: '2026-11-24', steps: 7460 }, { date: '2026-11-25', steps: 8412 },
];
it('summarises today, the seven days up to today and the average of the seven complete days before', () => {
  const s = stepsSummary(rows, '2026-11-25');
  expect(s.today).toBe(8412);
  expect(s.series7d.map((p) => p.date)).toEqual(['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25']);
  expect(s.series7d[4]).toEqual({ date: '2026-11-23', value: null });
  expect(s.avg7d).toBe(7885);   // (6990+5210+11380+7620+8650+7460) / 6, the day without a reading left out
});
it('has no today and no average when there is nothing to read', () => {
  expect(stepsSummary([], '2026-11-25')).toEqual({ today: null, avg7d: null, series7d: expect.arrayContaining([{ date: '2026-11-25', value: null }]) });
  expect(stepsSummary([], '2026-11-25').series7d).toHaveLength(7);
});
it('keeps a real zero as zero', () => {
  expect(stepsSummary([{ date: '2026-11-25', steps: 0 }], '2026-11-25').today).toBe(0);
});
```

- [ ] **Step 2: See it fail.** `pnpm vitest run --project shared tests/shared/steps.test.ts`
- [ ] **Step 3: Implement `stepsSummary`** (`avg7d` rounded to an integer; dates with the project's `addDays`).
- [ ] **Step 4: See it pass.**
- [ ] **Step 5: Worker test** in `tests/worker/api.test.ts`: seed `daily_metrics` with the eight synthetic rows above relative to the test's "today", `GET /api/overview`, expect `vitals.steps.today`, `vitals.steps.avg7d` and `vitals.steps.series7d.length === 7`. See it fail.
- [ ] **Step 6: Wire it.** Add `steps: StepsSummary` to `OverviewDTO.vitals`; in `overview.ts` make sure the `recent` query selects `steps` and reaches back at least 7 days before today, then `steps: stepsSummary(recent.map((r) => ({ date: r.date, steps: r.steps })), today)`. See it pass.
- [ ] **Step 7: Component test** in `components.test.tsx`:

```tsx
describe('StepsCard', () => {
  const steps = { today: 8412, avg7d: 7960, series7d: [6990, 5210, 11380, 7620, 8650, 7460, 8412].map((value, i) => ({ date: `2026-11-${19 + i}`, value })) };
  it('shows today, seven bars with today marked, and the average without judging it', () => {
    render(<StepsCard steps={steps} />);
    expect(screen.getByText('8.412')).toBeInTheDocument();
    expect(screen.getAllByTestId('steps-bar')).toHaveLength(7);
    expect(screen.getAllByTestId('steps-bar').at(-1)).toHaveAttribute('data-today');
    expect(screen.getByText('Média dos últimos 7 dias: 7.960.')).toBeInTheDocument();
    expect(screen.queryByText(/acima|abaixo/)).toBeNull();
  });
  it('says there is no reading today and still draws the week', () => {
    render(<StepsCard steps={{ ...steps, today: null, series7d: steps.series7d.map((p, i) => (i === 6 ? { ...p, value: null } : p)) }} />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Sem leitura de hoje.')).toBeInTheDocument();
    expect(screen.getAllByTestId('steps-bar')).toHaveLength(7);
  });
  it('survives an overview cached before steps existed', () => {
    render(<StepsCard steps={undefined} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
  it('shows a real zero as 0', () => {
    render(<StepsCard steps={{ ...steps, today: 0 }} />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
```

- [ ] **Step 8: See it fail, implement `StepsCard`, see it pass.** `Tile tone="blue"`, title "Passos" with the `Footprints` icon in the same chip the other vitals use; number in `numeral num-tone` via `formatNumber(today, 0)`; bars as a `role="img"` group labelled "Passos nos últimos 7 dias", height proportional to the week's maximum, today in `bg-ink`, the others in `bg-ink/35`, a missing day drawn as a 2 px stub; under them the short weekday of each date and "hoje".
- [ ] **Step 9:** `pnpm test && pnpm typecheck`. **Commit (authorized).** `feat(sports): daily steps on the overview`

### Task 6: Painel in variant B

**Files:**
- Modify: `apps/sports/src/web/routes/pages.tsx` (`DashboardPage`), `features/race/RaceCard.tsx`, `features/race/RaceRing.tsx`, `features/vitals/Vitals.tsx`, `features/weather/Weather.tsx` (`TodayTile`)
- Test: `apps/sports/tests/web/shell.test.tsx`, `tests/web/components.test.tsx`

**Interfaces:**
- Consumes: `Tile tone/hero`, `HeroBand`, `StepsCard`, `.num-hero`, `.num-tone`.
- Produces: `RaceRing({ daysLeft, animate, onZones?: boolean })` (with `onZones`, track and arc are drawn in `currentColor`, track at 20% opacity, no gradient, no glow).

- [ ] **Step 1: Tests.**
  - `shell.test.tsx` → `Painel layout`: rename to "opens with the race and today cards, above the training analysis" and invert the assertion (the `.h-80` placeholder precedes the heading "Análise dos treinos").
  - `components.test.tsx`:

```tsx
it('RaceCard puts the ring and numbers in a hero band and keeps the chart outside it', () => {
  const { container } = render(<RaceCard race={race} />);
  const band = container.querySelector('.hero-band')!;
  expect(within(band as HTMLElement).getByRole('img', { name: /dias para a prova/ })).toBeInTheDocument();
  expect(band.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)|text-zones/);
  expect(band.querySelector('.recharts-wrapper, [data-race-chart]')).toBeNull();
});
it('Vitals gives each metric its tone', () => {
  const { container } = render(<Vitals vitals={vitals} load={load} />);
  for (const [title, tone] of [['Body Battery', 'amber'], ['Sono', 'violet'], ['FC de repouso e HRV', 'pink'], ['VO2 máx. e carga', 'green']] as const)
    expect(screen.getByRole('heading', { name: title }).closest('.tile')).toHaveClass('tile-tone', `tone-${tone}`);
  expect(container.innerHTML).not.toMatch(/text-ink-3/);
});
it('TodayTile is a calm colored tile with no tertiary text', () => {
  // render with the file's QueryClient wrapper and a synthetic weather payload
  const tile = screen.getByRole('heading', { name: 'Hoje para treinar ao ar livre' }).closest('.tile')!;
  expect(tile).toHaveClass('tile-tone', 'tone-calm');
  expect(tile.innerHTML).not.toMatch(/text-ink-3/);
});
```

  - The existing test "keeps a worsening trend out of the green on-target pill" asserts by text, not by color class (update it if it relies on a class).
- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.**
  - `DashboardPage` order: `RaceCard`/`RaceInvite`, `TodayTile`, then `StepsCard` and `Vitals`, then `AnalysisFilters`, `Analysis`, `TrainingEvolution`, `BodySummaryCard`, `WeatherSection`, `Activities`. The two skeletons stay first. Five metric tiles: 4+4+4 and 6+6 at `lg`, two per row at `sm`.
  - `RaceCard`: `HeroBand` with `RaceRing onZones`, the race name, the date and the four figures (days in `num-hero`, times in 28 px); the on-target pill and the trend sentence inside the band in inherited color; `RaceChart` below the band on the neutral tile.
  - `Vitals`: `Metric` takes `tone` and passes it to `Tile`; value in `num-tone`; the chip is `bg-[color-mix(in_srgb,var(--tone)_40%,transparent)] text-ink`; Body Battery bar, sparklines and the gauge marker in `var(--color-ink)` (HRV line in `var(--color-ink-2)`); secondary text `text-ink-2` only; sleep stages keep their colors.
  - `TodayTile`: `tone="calm"`, temperature in `num-tone`.
- [ ] **Step 4: See them pass**, `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser**, both themes, desktop and 375 px, against the "PainelOusado" card of the artifact. Check a long race name (Review Focus 5): edit the active race name to 60 characters in the preview database, confirm it wraps, then restore it.
- [ ] **Step 6: Commit (authorized).** `feat(sports): Painel in Zonas 2`

---

## Phase 2 — Composição

### Task 7: Composição

**Files:**
- Modify: `apps/sports/src/web/features/body/ScoreCard.tsx`, `BodyKpis.tsx`, `shared.tsx` (`Delta`), `routes/pages.tsx` (`BodyPage` header buttons)
- Test: `apps/sports/tests/web/body-dashboard.test.tsx`

**Interfaces:**
- Produces: `Delta({ ..., plain?: boolean })` → with `plain`, same text, no tone class.

- [ ] **Step 1: Tests** in `body-dashboard.test.tsx`:

```tsx
it('makes the body score the hero, in one ink', () => {
  const hero = screen.getByRole('heading', { name: 'Pontuação corporal' }).closest('.tile')!;
  expect(hero).toHaveClass('tile-hero');
  expect(hero.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)/);
});
it('colors the four headline metrics and nothing else', () => {
  for (const [label, tone] of [['Peso', 'calm'], ['Gordura corporal', 'pink'], ['Gordura subcutânea', 'amber'], ['Massa muscular', 'blue']] as const)
    expect(screen.getByRole('group', { name: label })).toHaveClass('tile-tone', `tone-${tone}`);
  expect(document.querySelectorAll('.tile-tone')).toHaveLength(4);
  expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
});
it('keeps the better/worse colors of the deltas inside the colored tiles', () => {
  expect(within(screen.getByRole('group', { name: 'Peso' })).getByTestId('delta-prev').className).toMatch(/text-(good|bad|warn)-ink|text-ink-2/);
});
```

- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** `ScoreCard`: `Tile hero`, ring strokes in `currentColor` (track at 20%), score in `num-hero`, its `Delta` with `plain`. `BodyKpis`: `tone` per metric as in the test, value in `num-tone`, sparkline in `var(--color-ink)`, secondary text `text-ink-2`. `BodyPage`: the "Importar do Fitdays" link gets the `Button` primary classes (it stays an anchor).
- [ ] **Step 4: See them pass**, `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser**, both themes, desktop and 375 px, with synthetic measurements.
- [ ] **Step 6: Commit (authorized).** `feat(sports): Composição in Zonas 2`

---

## Phase 3 — Financeiro

### Task 8: Financeiro

**Files:**
- Modify: `apps/sports/src/web/features/finance/FinanceOverview.tsx`, `Kpis.tsx`, `FinancePanorama.tsx`, `AccountView.tsx`, `shared.tsx` (`SpendDelta`)
- Test: `apps/sports/tests/web/finance.test.tsx`

**Interfaces:**
- Produces: `SpendDelta({ value, children, plain?: boolean })` → with `plain`, no tone class.

- [ ] **Step 1: Tests** in `finance.test.tsx` (with the file's existing synthetic fixture):

```tsx
it('has one compact hero per tab and no colored tile', () => {
  expect(screen.getByTestId('kpi-surplus')).toHaveClass('tile-hero');           // Visão geral
  expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
  expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
});
it('the card tab makes the bill total the hero', () => {
  fireEvent.click(screen.getByRole('radio', { name: 'Cartão' }));
  expect(screen.getByTestId('kpi-total')).toHaveClass('tile-hero');
  expect(document.querySelectorAll('.tile-hero')).toHaveLength(1);
  expect(document.querySelectorAll('.tile-tone')).toHaveLength(0);
});
it('a negative surplus is told by its sign inside the hero, with no status color', () => {
  // fixture month with spending above income
  const hero = screen.getByTestId('kpi-surplus');
  expect(hero.textContent).toMatch(/[−-]\s?R\$/);
  expect(hero.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)/);
});
it('keeps the category colors', () => {
  expect(document.querySelector('[data-cat]')!.getAttribute('style')).toMatch(/var\(--color-cat\d\)|var\(--color-cat-other\)/);
});
```

- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** `Tile hero` on "Sobrou" and on "Total da fatura", same grid span as today; every KPI number (hero or not) in `numeral num-kpi`; inside the two heroes drop the tone classes and pass `plain` to `SpendDelta`. Conta and Panorama: pick the tile that answers "how much is left / what is the balance" as that tab's hero, or leave the tab without one if no single number does; say which in the commit message.
- [ ] **Step 4: See them pass**, `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser**, the four tabs, both themes, desktop and 375 px. Import a synthetic CSV whose bill total is `R$ 123.456,78` and confirm the hero does not overflow (Review Focus 3); remove the synthetic import afterwards.
- [ ] **Step 6: Commit (authorized).** `feat(sports): Financeiro in Zonas 2`

---

## Phase 4 — Provas, Configurações, entrada

### Task 9: The remaining screens

**Files:**
- Modify: `apps/sports/src/web/routes/pages.tsx` (`RacesPage`, `SettingsPage`, `RaceRow`), `auth/LoginScreen.tsx`
- Test: `apps/sports/tests/web/components.test.tsx`, `tests/web/auth.test.tsx`

- [ ] **Step 1: Tests.** New `describe('page headers')` rendering `RacesPage` and `SettingsPage` with pending queries (as `shell.test.tsx` does):

```tsx
expect(screen.getByRole('heading', { level: 1, name: 'Provas' })).toHaveClass('page-title');
expect(screen.getByText('Cadastre a próxima prova e acompanhe as anteriores.')).toBeInTheDocument();
expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toHaveClass('page-title');
expect(screen.getByText('Clima, chave da Garmin, aparência e sessão deste aparelho.')).toBeInTheDocument();
```

  In `auth.test.tsx`: the submit button has class `min-h-12` and `bg-ink`; the card has no `rounded-[22px]`.
- [ ] **Step 2: See them fail.**
- [ ] **Step 3: Implement.** Both pages: the header block the other pages use, above the grid (in `SettingsPage` also while the skeleton shows). All tiles stay neutral. `RaceRow` icon buttons: `<Button icon variant="ghost">` without border. `LoginScreen`: `CARD` → `rounded-[var(--radius-tile)]`, `shadow-[var(--shadow-glow)]`; `PRIMARY` → `<Button variant="primary" size="lg" className="w-full">`; inner radii `var(--radius-control)`. Scene, copy and flow untouched.
- [ ] **Step 4: See them pass**, `pnpm test && pnpm typecheck`.
- [ ] **Step 5: Browser:** Provas, Configurações and the login (sign out in the preview), both themes, desktop and 375 px.
- [ ] **Step 6: Commit (authorized).** `feat(sports): Provas, Configurações and login in Zonas 2`

---

## Phase 5 — Fecho

### Task 10: Review and the guide

- [ ] **Step 1:** `pnpm test && pnpm typecheck` on the whole branch.
- [ ] **Step 2:** Walk the spec's "Pronto quando" list in the browser, one line at a time, both themes, desktop and 375 px, plus `prefers-reduced-motion` and the PWA install prompt.
- [ ] **Step 3:** One independent review of the whole branch (superpowers:requesting-code-review). Apply what it finds yourself, each fix with its test; no second round.
- [ ] **Step 4:** Update the "Zonas 2" artifact guide so it describes what was built: the principle "A cor é dado" becomes the three tile types of the spec; the components list gains `Tile` `tone`/`hero`, `HeroBand` and the Passos tile; the change list marks items 1 to 25 as applied.
- [ ] **Step 5:** Tell the owner what is done and what stayed open (data colors in Gelo), and ask whether to merge into `main`.
