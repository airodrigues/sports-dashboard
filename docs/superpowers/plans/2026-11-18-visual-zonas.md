# Visual Zonas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reskin the Sports dashboard in the approved "Zonas" direction, with a sidebar shell, the race-countdown ring and load-in animations, and keep every piece of content it shows today.

**Architecture:**
- **Tokens:** they change value in `packages/ui/src/styles/tokens.css`, and the zone gradient becomes a token.
- **Motion helpers:** a small module, `apps/sports/src/web/lib/motion.ts`, provides first-load detection, count-up and the heartbeat timing. CSS keyframes in the tokens file do the rest.
- **Shell:** the app shell moves out of `main.tsx` into `src/web/shell/`.
- **Components:** each dashboard component is restyled in place. No API, metric or copy changes beyond those named here.

**Tech Stack:**
- React 19, TanStack Router and Query
- Tailwind 4 (`@theme` tokens)
- Recharts 3, lucide-react
- Vitest with jsdom and Testing Library

**Spec:** `docs/superpowers/specs/2026-11-18-visual-zonas-design.md`. The visual reference is `docs/superpowers/specs/2026-11-18-visual-zonas-prototype.html`, option C.

## Global Constraints

- No new runtime or dev dependencies. Animations use CSS, SVG and `requestAnimationFrame` only.
- Every animation is off under `prefers-reduced-motion: reduce`, and the final state shows immediately.
- Animations play only on the first load of each page in a session. Changing period or sport filters never replays them.
- All content present today stays:
  - race estimate chart;
  - analysis (volume, pace × HR, zones);
  - 24 h and 7-day forecast;
  - heat card;
  - activities list and detail drawer;
  - key banner and offline notice.
- Data-series colors keep the validated tokens `--color-z1..z5`, `--color-run/ride/other`. The zone gradient is decoration and never the only carrier of meaning.
- Palette, verbatim from the spec:
  - bg `#18131f`;
  - surface (card) `#221c2c`;
  - raised `#2a2336`;
  - line `rgba(255,255,255,.08)`;
  - ink `#fbf8ff` / ink-2 `#c2b8cf` / ink-3 `#8a7f99`;
  - accent `#ff6a8d`;
  - glows: pink at the top right, blue on the left.
- Zone gradient: `linear-gradient(90deg, #4c8df6, #2ead6b 35%, #e6a23c 68%, #e0457b)`.
- Copy is pt-BR. 375 px width has no horizontal page scroll. The light theme is untouched (out of scope).

## Review Focus

1. **Reduced-motion users.** Numbers show their final value on first paint, nothing moves, and nothing starts at 0. Owned by Task 2.
2. **Hidden tab or installed PWA in the background.** `requestAnimationFrame` does not run, so a count-up that starts while `document.hidden` must render the final value, not stay at 0. Owned by Task 2.
3. **Filter changes.** Switching 7D→90D re-renders charts without replaying the entry animation. Owned by Task 2 (`useFirstLoad`) and checked in Task 8.
4. **No active race.** The race slot shows an invite to register one, linking to `/provas`, instead of collapsing. Owned by Task 5.
5. **Missing resting HR.** With `restingHr.value === null`, the heart does not pulse and the value shows `—`. Owned by Task 7.

---

### Task 1: Zonas tokens and surfaces

**Files:**
- Modify: `packages/ui/src/styles/tokens.css`
- Test: `apps/sports/tests/web/theme.test.ts` (new; reads the CSS file as text, like `pwa.test.ts` does)

**Interfaces:**
- Produces:
  - CSS tokens: `--color-bg`, `--color-surface`, `--color-raised`, `--color-line`, `--color-ink`, `--color-ink-2`, `--color-ink-3`, `--color-accent` (`#ff6a8d`), `--gradient-zones`.
  - `.tile`, whose `::before` draws the 2 px zone line at the top.
  - `body`, with the two radial glows over `--color-bg`.
  - Keyframes `rise`, `grow-y`, `grow-x`, `draw`, `ring-fill` (from `stroke-dashoffset: var(--circ)`), `beat`, `drift`, `fall`, `ping`.
  - Utility classes `.anim-rise`, `.anim-grow-y`, `.anim-grow-x`, `.anim-draw`, `.anim-ring`, `.anim-beat`.
  - `.anim-drift`, `.anim-fall` and `.anim-ping` are ambient loops for the weather icon and the "connected" dot. They are not gated by `data-animate`, but reduced motion stops them.
  - Every `.anim-*` class applies only under `[data-animate='on']` on an ancestor.

- [ ] **Step 1: Write the failing test** (`theme.test.ts`)
  - `it('uses the Zonas palette')`: the `@theme` block contains `--color-bg: #18131f`, `--color-surface: #221c2c`, `--color-raised: #2a2336`, `--color-ink-2: #c2b8cf` and `--color-accent: #ff6a8d`.
  - `it('defines the zone gradient and the tile top line')`: the file contains `--gradient-zones` with the four stops above, and a `.tile::before` rule that uses `var(--gradient-zones)`.
  - `it('keeps text readable')`: parse the hex values and compute the WCAG contrast. Expected: ink vs surface ≥ 7, ink-2 vs surface ≥ 4.5, ink-3 vs surface ≥ 3.
  - `it('gates animations behind data-animate and reduced motion')`: the file contains `[data-animate='on'] .anim-rise` and a `prefers-reduced-motion: reduce` block that sets `animation: none`.
- [ ] **Step 2: Run** `pnpm --filter sports exec vitest run --project web tests/web/theme.test.ts`. Expected: FAIL (old values).
- [ ] **Step 3: Implement.**
  - Change the token values. Keep the zone, series and status tokens and the light block.
  - Add the gradient, the glows on `body`, `.tile::before`, the keyframes and the `.anim-*` utilities.
  - Durations and easing from the prototype:
    - rise .7s with `cubic-bezier(.2,.8,.2,1)`;
    - grow .9s, draw 1.4s;
    - beat uses `var(--beat, 1s)` with the prototype's double-pulse steps.
  - Raise `--radius-tile` to `20px`.
  - Replace the existing reduced-motion block with `animation: none !important; transition: none !important`.
- [ ] **Step 4: Run** the same test. Expected: PASS. Then run `pnpm --filter sports test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(ui): Zonas palette, zone gradient and motion keyframes`.

### Task 2: Motion helpers

**Files:**
- Create: `apps/sports/src/web/lib/motion.ts`
- Test: `apps/sports/tests/web/motion.test.tsx`

**Interfaces:**
- Produces:
  - `prefersReducedMotion(): boolean`, which reads `matchMedia('(prefers-reduced-motion: reduce)')` and returns false when `matchMedia` is missing.
  - `useFirstLoad(key: string): boolean`. It is true on the first mount of `key` in this JS session and false on later mounts. A module-level `Set` holds the seen keys, plus an exported `resetFirstLoad()` for tests. It returns false when reduced motion is on.
  - `useCountUp(target: number | null, opts?: { durationMs?: number; animate?: boolean }): number | null`:
    - eases from 0 to `target` with an ease-out cubic over 1100 ms by default;
    - returns `target` immediately when `animate` is false, reduced motion is on, `document.hidden` is true, or `target` is null;
    - rounds to an integer.
  - `<CountUp value={number|null} animate={boolean} format?={(n:number)=>string} />` renders `format(useCountUp(...))`, or `—` for null.
  - `beatSeconds(bpm: number | null): number | null` returns `60 / bpm` rounded to 3 decimals, and null for null or non-positive values.

- [ ] **Step 1: Write the failing tests**
  - `beatSeconds(61)` → `0.984`; `beatSeconds(null)` → `null`; `beatSeconds(0)` → `null`.
  - `useFirstLoad`: render a probe with key `'dash'`, which reports true. Unmount, render again with the same key, and it reports false. Key `'body'` still reports true.
  - `CountUp` with `animate` and reduced motion mocked to true shows `61` on first render.
  - `CountUp` with `animate` and `document.hidden` mocked true shows `61` on first render.
  - `CountUp` with `animate` and normal motion: use `vi.useFakeTimers()` with a mocked `requestAnimationFrame`. The first render shows `0`. After advancing 1200 ms it shows `61`.
  - `CountUp` with `value={null}` shows `—`.
- [ ] **Step 2: Run** `pnpm --filter sports exec vitest run --project web tests/web/motion.test.tsx`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `motion.ts` with the interfaces above.
- [ ] **Step 4: Run** the test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): motion helpers (first load, count-up, heartbeat)`.

### Task 3: App shell with sidebar and bottom tab bar

**Files:**
- Create: `apps/sports/src/web/shell/AppShell.tsx`
- Modify: `apps/sports/src/web/main.tsx`. The root route renders `<AppShell><OfflineNotice/><Outlet/></AppShell>`, and the `NAV` array moves to AppShell.
- Test: `apps/sports/tests/web/shell.test.tsx`

**Interfaces:**
- Consumes: `useOverview()` from `src/web/api.ts`. Its `sync` field feeds the status pill.
- Produces:
  - `AppShell({ children }: { children: ReactNode })`.
  - `SyncPill({ sync }: { sync: OverviewDTO['sync'] | undefined })`. It shows a pulsing dot plus `Garmin conectado`. When `sync.authError` is true it shows `Chave da Garmin recusada` with a red dot and no pulse. Below that it shows `Sincronizado às HH:MM` (or `Aguardando a primeira sincronização`), plus `Histórico N%` while a backfill is pending.
  - The time and progress logic moves from `TopBar.tsx`'s `SyncStatus` into an exported helper, `syncSummary(sync)`, which returns `{ last: string | null; progress: number | null }`. TopBar then drops `SyncStatus`.

- **Desktop layout (`lg` and up):** a 228 px sidebar holds:
  - the brand ("Sports", icon chip with `--gradient-zones`);
  - the four nav links, with the active one on an accent-tinted pill and a 3 px accent inset bar;
  - `SyncPill` at the bottom.
- **Below `lg`:** a fixed bottom tab bar with the same four links, as icon above label. It sits at least 56 px tall and is padded for `env(safe-area-inset-bottom)`. Main gets bottom padding so content is not hidden.
- **Icons:** lucide `LayoutGrid`, `Scale`, `Flag`, `Settings`.

- [ ] **Step 1: Write the failing tests.** Render the shell inside a memory router (`createMemoryHistory`, root route = AppShell) and a `QueryClientProvider`, with `fetch` stubbed to a pending promise.
  - There are links named `Painel`, `Composição`, `Provas`, `Configurações`. The one for `/` has class `active` at path `/`.
  - `SyncPill` with a sync object whose last `lastRecentAt` is `2026-11-18T21:51:00Z` and one pending stream at 8 % shows `Sincronizado às 18:51` and `Histórico 8%`.
  - `SyncPill` with `authError: true` shows `Chave da Garmin recusada`.
- [ ] **Step 2: Run** `pnpm --filter sports exec vitest run --project web tests/web/shell.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** AppShell and SyncPill, and wire `main.tsx`.
- [ ] **Step 4: Run** the shell tests, then the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): sidebar shell with Garmin status and mobile tab bar`.

### Task 4: Page header

**Files:**
- Modify: `apps/sports/src/web/features/topbar/TopBar.tsx`
- Test: `apps/sports/tests/web/components.test.tsx` (add a `describe('TopBar')`)

**Interfaces:**
- Consumes: `useSyncNow` and `useWeather` (unchanged).
- Produces: `TopBar(props)` with unchanged props. It renders:
  - `h1` greeting at `text-[44px] font-extrabold tracking-[-0.03em]`;
  - below it, the long date `quarta-feira, 18 de novembro` (`Intl` `weekday:'long', day:'numeric', month:'long'`, `America/Sao_Paulo`);
  - right-aligned on desktop: the two `Segmented` controls and a text button `Sincronizar`, with a `RefreshCw` icon that spins while pending (the accessible name stays `Sincronizar agora`);
  - the compact weather below `lg` and `KeyBanner`, unchanged.
- `Segmented` active state in Zonas: ink background with bg-colored text.

- [ ] **Step 1: Write the failing tests.** Fake the system time at `2026-11-18T21:51:00Z` and wrap in a `QueryClientProvider` with pending `fetch`.
  - The page shows `quarta-feira, 18 de novembro`.
  - The `button` named `Sincronizar agora` is visible as text `Sincronizar`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): Zonas page header`.

### Task 5: Race card with countdown ring, and invite card

**Files:**
- Create: `apps/sports/src/web/features/race/RaceRing.tsx`, `apps/sports/src/web/features/race/RaceInvite.tsx`
- Modify: `apps/sports/src/web/features/race/RaceCard.tsx`, `apps/sports/src/web/features/race/RaceChart.tsx` (estimate line stroke uses an SVG gradient from `--color-z2` to `--color-z5`), `apps/sports/src/web/routes/pages.tsx` (render `RaceInvite` when `o.race` is null)
- Test: `apps/sports/tests/web/components.test.tsx` (update `describe('RaceCard')`, add `describe('RaceRing')` and `describe('RaceInvite')`)

**Interfaces:**
- Consumes: `CountUp`, `useFirstLoad` (Task 2); `--gradient-zones` (Task 1).
- Produces:
  - `RACE_CYCLE_DAYS = 112` (16 weeks), exported from `RaceRing.tsx`.
  - `ringFraction(daysLeft: number): number` = `clamp(1 - daysLeft / 112, 0, 1)`.
  - `RaceRing({ daysLeft, animate }: { daysLeft: number; animate: boolean })`:
    - a 170 px SVG ring, radius 74, stroke 12, track `rgba(255,255,255,.07)`;
    - the progress stroke uses a `linearGradient` with the four zone stops;
    - `stroke-dasharray` is the circumference and `stroke-dashoffset` is `circ × (1 − fraction)`; with `animate`, it gets `anim-ring` and `--circ`;
    - the center shows the `CountUp` day count over `dias para a prova`, or `Hoje` / `é o dia da prova` when `daysLeft === 0`;
    - root `role="img"` with `aria-label` `Faltam N dias para a prova`, or `A prova é hoje`.
  - `RaceInvite()`: a Tile titled `Próxima prova` with the text `Cadastre sua próxima prova para acompanhar a preparação aqui.` and a link `Cadastrar prova` to `/provas`.
- **Layout:**
  - The RaceCard header is flag icon + name + short date. The aside "faltam N dias" is removed, since the ring carries it.
  - The body is a grid: ring | `dl` with the same four facts.
  - The estimate value uses `--gradient-zones` as clipped text.
  - The gap/trend sentence becomes a green pill when on target, or a plain sentence otherwise.
  - `RaceChart` sits full width below.
  - The Riegel footnote stays.

- [ ] **Step 1: Write the failing tests.**
  - `ringFraction(112)` → `0`; `ringFraction(56)` → `0.5`; `ringFraction(0)` → `1`; `ringFraction(200)` → `0`.
  - `RaceCard` with `daysLeft: 47` shows `getByRole('img', { name: 'Faltam 47 dias para a prova' })` plus the existing assertions for `1:50:00 · 5:13/km`, `1:53:40 · 5:23/km` and `Estimativa atual`.
  - `RaceCard` with `daysLeft: 0` shows the image named `A prova é hoje`. This replaces the old `'é hoje'` test.
  - `RaceInvite` has a link `Cadastrar prova` with `href="/provas"`.
- [ ] **Step 2: Run** the component tests. Expected: FAIL.
- [ ] **Step 3: Implement.** In `DashboardPage`: `{o.race ? <RaceCard race={o.race} /> : <RaceInvite />}`. `TodayTile` always gets `wide={false}`.
- [ ] **Step 4: Run** the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): race countdown ring and race invite`.

### Task 6: Charts in Zonas style

**Files:**
- Modify:
  - `apps/sports/src/web/features/charts.tsx`: add `ZONE_STOPS` and `<ZoneGradientDefs id />`;
  - `apps/sports/src/web/features/analysis/VolumeChart.tsx`;
  - `apps/sports/src/web/features/evolution/TrainingEvolution.tsx`: EF chart;
  - `apps/sports/src/web/features/Sparkline.tsx`.
- Test: `apps/sports/tests/web/components.test.tsx` (add `describe('chart styling')`)

**Interfaces:**
- Consumes: `useFirstLoad('dashboard')` (Task 2). `isAnimationActive` and `animationDuration={900}` on Recharts series are true only when it returns true.
- Produces:
  - `ZONE_STOPS` = `[['0%','#4c8df6'],['35%','#2ead6b'],['68%','#e6a23c'],['100%','#e0457b']]`.
  - `ZoneGradientDefs({ id, vertical }: { id: string; vertical?: boolean })` renders `<defs><linearGradient id>` with those stops. `vertical` runs bottom→top.
  - `Sparkline` gains `area?: boolean`. It fills under the line with the line color at 0.3→0 opacity and draws an end dot.
- **Running bars:**
  - fill `url(#vol-run)`, a vertical gradient from `--color-z2` at the base to `--color-z5` at the top;
  - `radius={[6,6,0,0]}`.
  - Cycling and other keep their validated flat colors, since they are separate series.
- **Lines:** the 4-week average line is `--color-ink` at 2.5 px. The EF line is `--color-z3` with an area fill. The legend swatches match.

- [ ] **Step 1: Write the failing test.** Render `<svg><ZoneGradientDefs id="t" vertical /></svg>`.
  - It contains `linearGradient#t` with 4 `stop`s, the first `#4c8df6` and the last `#e0457b`.
  - The gradient has `x1="0" y1="1" x2="0" y2="0"`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the defs, then restyle the three charts. Recharts renders nothing in jsdom, so the charts themselves are verified in Step 5.
- [ ] **Step 4: Run** the full suite. Expected: PASS.
- [ ] **Step 5: Browser check.**
  - Start the `sports` preview and open `/` at 1440 px.
  - Bars show the blue-to-pink gradient, the average line is white, and EF is green with an area fill.
  - Switching `30D`→`90D` does not replay the bar growth.
- [ ] **Step 6: Commit** `feat(sports): Zonas chart styling with first-load animation`.

### Task 7: Vitals, today, body and activities cards

**Files:**
- Modify:
  - `apps/sports/src/web/features/vitals/Vitals.tsx`;
  - `apps/sports/src/web/features/weather/Weather.tsx` (`TodayTile`, `WeatherIcon`);
  - `apps/sports/src/web/features/evolution/BodyEvolution.tsx` (empty state only);
  - `apps/sports/src/web/features/activities/ActivityRows.tsx`.
- Test: `apps/sports/tests/web/components.test.tsx`

**Interfaces:**
- Consumes: `CountUp`, `beatSeconds`, `useFirstLoad` (Task 2); the `.anim-*` classes (Task 1).
- Produces: `loadMarker(ratio: number | null): number | null` = `clamp(ratio / 1.6, 0, 1)` (null passes through), exported from `Vitals.tsx`.
- **Vitals (`Metric`):**
  - The title gets an icon chip: 30 px, radius 9, accent-tinted background, accent icon.
  - The value is 46 px.
  - Body Battery: a 10 px bar filled to `latest`%, with an amber gradient and `anim-grow-x`.
  - Sleep: the stage bar gets `anim-grow-x`.
  - Resting HR:
    - the `HeartPulse` chip gets `anim-beat`, with `style={{'--beat': `${beatSeconds(v)}s`}}`;
    - no `anim-beat` class when `beatSeconds` is null;
    - the sparklines use `area`.
  - VO2 and load: a gauge bar in `--gradient-zones` with a marker circle at `loadMarker(ratio)`. The marker is omitted when the ratio is null.
- **`TodayTile`:**
  - The weather icon gets `drift` on the cloud. Rain codes get three falling drops.
  - A three-box stats row: Umidade, Vento, Chuva.
  - The best window becomes a green callout (`bg-good/10 border-good/30`).
- **`BodyEvolution` empty state:**
  - a scale icon;
  - three dashed placeholder boxes labeled `Peso`, `Gordura` and `Músculo`, showing `— kg`, `— %` and `— kg`;
  - a link button `Registrar medição` to `/composicao`, with an ink background and bg-colored text.
- **`ActivityRows`:** each sport icon sits in a 32 px chip, and rows get a hover background in `raised`.

- [ ] **Step 1: Write the failing tests.**
  - `loadMarker(1.35)` → `0.84375`; `loadMarker(2)` → `1`; `loadMarker(null)` → `null`.
  - `Vitals` with `restingHr.value: 61`: the heart chip has class `anim-beat` and inline `--beat: 0.984s`.
  - With `restingHr.value: null`: no element has `anim-beat`, and the value shows `—`.
  - `BodyEvolution` with `latestAt: null` shows `Peso`, `Gordura`, `Músculo` and a link `Registrar medição` with `href="/composicao"`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite. Expected: PASS.
- [ ] **Step 5: Commit** `feat(sports): Zonas vitals, today, body and activity cards`.

### Task 8: Dashboard composition and staggered entry

**Files:**
- Modify: `apps/sports/src/web/routes/pages.tsx` (`DashboardPage`, plus `data-animate` on the other pages' root)
- Test: `apps/sports/tests/web/components.test.tsx` (add `describe('stagger')` on a pure helper)

**Interfaces:**
- Consumes: `useFirstLoad` (Task 2).
- Produces: `staggerStyle(index: number): CSSProperties` = `{ animationDelay: `${Math.min(index, 10) * 60}ms` }`, exported from `src/web/lib/motion.ts`. Add it there and test it here.
- **Grid at `lg`:**
  - row 1: race (span 7) + today (span 5);
  - row 2: training evolution (7) + body (5);
  - row 3: the four vitals (3 each);
  - then Analysis, WeatherSection and Activities with their current spans.
- **Entry animation:** the dashboard root gets `data-animate={useFirstLoad('dashboard') ? 'on' : 'off'}`. Each direct grid child gets `anim-rise` and `style={staggerStyle(i)}`. The Composição, Provas and Configurações pages use their own keys.

- [ ] **Step 1: Write the failing test.** `staggerStyle(0).animationDelay` → `'0ms'`; `staggerStyle(3)` → `'180ms'`; `staggerStyle(25)` → `'600ms'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite and `pnpm --filter sports typecheck`. Expected: PASS and no errors.
- [ ] **Step 5: Commit** `feat(sports): Zonas dashboard grid and staggered entry`.

### Task 9: Visual verification

**Files:** none, unless the checks find something. Any fix goes into the task that owns the file, with a test where the defect is testable.

- [ ] **Step 1: Desktop (1440 px).**
  - Screenshot `/`, `/composicao`, `/provas` and `/config`.
  - Compare `/` with prototype option C: palette, zone lines, ring, header, sidebar.
- [ ] **Step 2: Phone (375 px).**
  - The bottom tab bar is visible.
  - `document.documentElement.scrollWidth <= 375` on every page.
  - The race name and the numbers do not overflow.
- [ ] **Step 3: Reduced motion.**
  - With `matchMedia('(prefers-reduced-motion: reduce)')` true, reload: numbers are final on first paint and nothing animates.
- [ ] **Step 4: Filter change.** Click `90D` after load: no card re-enters and no count-up replays.
- [ ] **Step 5: Final run.** `pnpm --filter sports test` and `pnpm --filter sports typecheck`. Expected: all pass. Commit any fixes as `fix(sports): …`.
