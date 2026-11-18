# Dashboard Garmin + Clima — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel pessoal de performance (Garmin + clima + composição corporal + modo prova), instalável como PWA, rodando inteiro num Cloudflare Worker no plano gratuito.

**Architecture:** Um Worker serve a SPA (assets estáticos) e uma API Hono. Um Cron Trigger a cada 15 min executa **uma** unidade de sincronização com a Garmin Personal API, gravando no D1. Todas as métricas derivadas são funções puras em `src/shared`, testadas isoladamente; o Worker só agrega em SQL e devolve JSON.

**Tech Stack:** pnpm workspaces · TypeScript · Vite + `@cloudflare/vite-plugin` · Hono · Drizzle ORM + D1 · Zod · jose · React · TanStack Router + Query (persistência IndexedDB) · Tailwind CSS v4 · shadcn/ui · Recharts · Lucide · vite-plugin-pwa · Vitest (+ `@cloudflare/vitest-pool-workers`, Testing Library).

**Spec:** `docs/superpowers/specs/2026-11-18-dashboard-garmin-clima-design.md` (ler junto; §-referências abaixo apontam para ele).

## Global Constraints

- Plano gratuito: 10 ms de CPU por execução, 50 subrequests por execução; Worker **nunca** renderiza HTML; **nunca** processa FIT.
- Cada execução do cron faz **uma** unidade de trabalho (spec §8.2).
- `GARMIN_PERSONAL_API_KEY` só em Worker secret e `.dev.vars` (no `.gitignore`); nunca em código, log, resposta da API ou fixture.
- Fixtures commitadas são anonimizadas: sem nomes, IDs de perfil, URLs de imagem; lat/lon substituídas por `-23.5505, -46.6333`.
- Todo valor calculado por nós é rotulado "estimativa" na UI.
- Locale `pt-BR`, unidades métricas, fuso `America/Sao_Paulo`; semanas de segunda a domingo usando `startTimeLocal`.
- Todas as constantes de §9 vivem só em `apps/sports/src/shared/metrics-config.ts`.
- Garmin base URL `https://personal.connectapi.garmin.com`; token: `POST /personalapitoken-service/personal-api/personal-api-key/token` com `Authorization: ApiKey <chave>`.
- Visual: fundo `#09090B`/`#111113`, borda `1px solid rgba(255,255,255,0.08)`, `tabular-nums`, zonas Z1 cinza, Z2 azul, Z3 verde, Z4 laranja, Z5 vermelho.
- Ao escrever qualquer gráfico, carregar a skill `dataviz`; ao desenhar telas, a skill `frontend-design:frontend-design`.

## Review Focus

1. **Campos nulos/ausentes da Garmin** (força sem FC/GPS, esteira sem lat/lon, 204 "no data"): grava `null`, UI mostra "—", nada quebra → testes em Task 3 e Task 6.
2. **Instalação nova, banco vazio** (backfill 0 %): painel renderiza estados vazios e progresso de sync, nenhum `NaN` → teste em Task 8.
3. **Chave expirada/inválida** (401 na troca de token): sync para, banner aparece, sem tempestade de retentativas → teste em Task 5.
4. **Fronteira de semana/fuso** (corrida domingo 23:30 local = segunda UTC): conta na semana do domingo → teste em Task 6.
5. **Composição com uma só medição ou campos vazios** (só peso é obrigatório): deltas "—", sem `NaN` → teste em Task 6.

---

## File Structure

```
package.json · pnpm-workspace.yaml · tsconfig.base.json · .gitignore · README.md
packages/ui/
  package.json · src/index.ts · src/styles/tokens.css · src/lib/cn.ts
  src/components/   (shadcn: button, card, badge, input, label, select, sheet, dialog, skeleton, table, tabs, tooltip, chart)
apps/sports/
  package.json · wrangler.jsonc · vite.config.ts · vitest.config.ts · drizzle.config.ts · index.html · .dev.vars.example
  migrations/                     (gerado pelo drizzle-kit)
  scripts/capture-fixtures.ts     (Node; usa .dev.vars)
  public/icons/                   (PWA)
  src/worker/
    index.ts            app Hono + export { fetch, scheduled }
    env.ts              tipo Env
    db/schema.ts · db/client.ts
    auth/access.ts      middleware JWT do Access
    garmin/client.ts    token + GET
    garmin/map.ts       DTO Garmin → linhas do D1
    sync/streams.ts     janelas, intervalos, ordem
    sync/scheduler.ts   pickTask (puro)
    sync/runner.ts      runOneUnit
    weather/openmeteo.ts
    routes/overview.ts · analysis.ts · activities.ts · body.ts · races.ts · settings.ts · weather.ts · sync.ts
  src/shared/
    metrics-config.ts · sports.ts · dates.ts · format.ts · api-types.ts
    metrics/load.ts · riegel.ts · efficiency.ts · race.ts · outdoor.ts · heat.ts · body.ts
  src/web/
    main.tsx · router.tsx · query.ts · api.ts
    routes/__root.tsx · index.tsx · body.tsx · races.tsx · settings.tsx
    features/topbar/ · race/ · evolution/ · vitals/ · analysis/ · weather/ · activities/ · body/ · races/ · settings/
  tests/
    fixtures/garmin/*.json
    shared/*.test.ts · worker/*.test.ts · web/*.test.tsx
```

---

### Task 1: Monorepo, Worker + SPA “hello”, testes rodando

**Files:**
- Create: arquivos raiz; `packages/ui/{package.json,src/index.ts,src/lib/cn.ts,src/styles/tokens.css}`; `apps/sports/{package.json,wrangler.jsonc,vite.config.ts,vitest.config.ts,index.html,.dev.vars.example}`; `apps/sports/src/worker/{index.ts,env.ts}`; `apps/sports/src/web/main.tsx`
- Test: `apps/sports/tests/worker/health.test.ts`

**Interfaces:**
- Produces: `app` (Hono) exportado de `src/worker/index.ts`; `type Env = { DB: D1Database; ASSETS: Fetcher; GARMIN_PERSONAL_API_KEY: string; CF_ACCESS_TEAM_DOMAIN?: string; CF_ACCESS_AUD?: string; DEV_BYPASS_ACCESS?: string }`; `GET /api/health → { ok: true }`.

- [ ] **Step 1:** `git init`; `.gitignore` com `node_modules`, `dist`, `.wrangler`, `.dev.vars`, `fixtures-raw/`. `pnpm-workspace.yaml` com `apps/*` e `packages/*`. Instalar deps (versões resolvidas pelo pnpm e travadas no lockfile).
- [ ] **Step 2:** `wrangler.jsonc`: `name: "sports"`, `main: "src/worker/index.ts"`, `compatibility_date` = data da instalação, `assets: { not_found_handling: "single-page-application" }`, `d1_databases: [{ binding: "DB", database_name: "sports-db", migrations_dir: "migrations" }]`, `triggers: { crons: ["*/15 * * * *"] }`. `vite.config.ts` com `@cloudflare/vite-plugin`, React e `@tailwindcss/vite`.
- [ ] **Step 3: Teste que falha**

```ts
// tests/worker/health.test.ts  (pool de workers)
import { SELF } from 'cloudflare:test';
it('GET /api/health', async () => {
  const r = await SELF.fetch('http://x/api/health');
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
});
```

- [ ] **Step 4:** `pnpm --filter sports test` → FAIL (rota inexistente).
- [ ] **Step 5:** Implementar a rota em `src/worker/index.ts`; `main.tsx` renderiza “Sports” com fundo de `tokens.css`. `vitest.config.ts` com dois projetos: `worker` (`@cloudflare/vitest-pool-workers`, aplica migrações) e `web` (jsdom).
- [ ] **Step 6:** `pnpm --filter sports test` → PASS; `pnpm --filter sports dev` abre a SPA e `/api/health` responde.
- [ ] **Step 7: Commit** `chore: scaffold monorepo, worker and spa`

---

### Task 2: Captura de fixtures reais + cliente Garmin

**Requer o dono:** chave em `apps/sports/.dev.vars` (`GARMIN_PERSONAL_API_KEY=...`), digitada por ele.

**Files:**
- Create: `scripts/capture-fixtures.ts`, `src/worker/garmin/client.ts`, `tests/fixtures/garmin/*.json`
- Test: `tests/worker/garmin-client.test.ts`

**Interfaces:**
- Produces:
  - `class GarminAuthError extends Error`
  - `getToken(db: DB, env: Env, fetchImpl: typeof fetch, now: Date): Promise<string>` — reusa token salvo em `garmin_token` se `exp - now > 10 min`; senão troca a chave e salva. 401/403 → `GarminAuthError`.
  - `createGarminClient(db: DB, env: Env, fetchImpl?: typeof fetch): { get<T>(path: string, query?: Record<string, string | number>): Promise<T | null> }` — 204 → `null`; 401 → renova token uma vez e repete; segunda falha → `GarminAuthError`; outros ≥400 → `Error` com status.
  - Cria `src/worker/db/schema.ts` com a tabela `garminToken` (`garmin_token(id INTEGER PK CHECK id=1, token TEXT, expires_at TEXT)`) e `src/worker/db/client.ts` (`getDb(env): DB`); gera `migrations/0001_*.sql`. A Task 3 acrescenta as demais tabelas.

- [ ] **Step 1:** Escrever `capture-fixtures.ts` (roda com `pnpm tsx`): lê `.dev.vars`, troca token, **imprime só os nomes dos campos** da resposta do token, decodifica `exp` do JWT. Chama cada endpoint da tabela de spec §5.1 para os últimos 7 dias (atividades: `limit=5`; um `activity/{id}`), salva bruto em `fixtures-raw/` (ignorado pelo git).
- [ ] **Step 2:** No mesmo script, anonimizar (remover `owner*`, `userProfileId`, `*ImageUrl*`, `displayName`, `fullName`; lat/lon → `-23.5505/-46.6333`) e gravar em `tests/fixtures/garmin/<endpoint>.json`. Medir `JSON.parse` + tamanho de cada resposta e imprimir tabela (ms, KB). Registrar no fim do arquivo `tests/fixtures/garmin/README.md`: campos do token, unidade de `fastestSplit_*` (segundos?), formato de datas, e qualquer resposta > 5 ms.
- [ ] **Step 3:** Rodar o script → fixtures criadas; conferir manualmente que nenhum dado pessoal ficou.
- [ ] **Step 4: Testes que falham** (fetch mockado):
  - `reuses stored token when exp is more than 10 min away` → 0 chamadas ao endpoint de token.
  - `exchanges key when token expires in 5 min` → 1 chamada com header `Authorization: ApiKey test-key`.
  - `throws GarminAuthError on 401 from token endpoint`.
  - `get returns null on 204`.
  - `get retries once with new token on 401 then succeeds`.
- [ ] **Step 5:** Implementar `client.ts`. **Step 6:** testes PASS.
- [ ] **Step 7: Commit** `feat: garmin client and anonymized fixtures`

---

### Task 3: Schema D1 e mapeadores Garmin → linhas

**Files:**
- Create: `src/worker/garmin/map.ts`, `drizzle.config.ts`, `migrations/0002_*.sql`; Modify: `src/worker/db/schema.ts`
- Test: `tests/worker/map.test.ts`

**Interfaces:**
- Produces (Drizzle, nomes de tabela exatos): `activities`, `activity_details`, `activity_weather`, `daily_metrics`, `body_composition`, `races`, `settings`, `sync_state`, `garmin_token`, `weather_cache`. Colunas = spec §8.1, em camelCase no TS e snake_case no SQL. Destaques:
  - `activities`: `id INTEGER PK` (activityId), `typeKey`, `name`, `startLocal TEXT`, `startUtc TEXT`, `durationS`, `movingDurationS`, `distanceM`, `avgSpeedMps`, `avgHr`, `maxHr`, `elevationGainM`, `hrZone1S..hrZone5S`, `trainingLoad`, `aerobicTe`, `anaerobicTe`, `vo2max`, `startLat`, `startLon`, `fastest1kS`, `fastest5kS`, `fastest10kS`, `fastest21kS`, `splitSummaries TEXT(json)`, `raw TEXT(json)`.
  - `daily_metrics`: `date TEXT PK`, `restingHr`, `restingHr7dAvg`, `stressAvg`, `steps`, `bbMin`, `bbMax`, `bbCharged`, `bbDrained`, `bbLatest`, `bbLatestAt`, `sleepTotalS`, `sleepDeepS`, `sleepLightS`, `sleepRemS`, `sleepAwakeS`, `sleepScore`, `hrvLastNight`, `hrvWeeklyAvg`, `hrvStatus`, `vo2max`.
  - `body_composition`: `id`, `measuredAt TEXT`, `weightKg NOT NULL`, `fatPct`, `visceralFat`, `bmi`, `muscleKg`, `boneKg`, `bmrKcal`, `bodyAge`, `waterPct`, `skeletalMusclePct`, `proteinPct`, `note`.
  - `races`: `id`, `name`, `date TEXT`, `distanceM DEFAULT 21097.5`, `targetS`, `location`, `status ('active'|'done')`, `resultS`, `resultActivityId`.
  - `sync_state`: `stream PK`, `backfillCursor`, `backfillDone INTEGER`, `lastRecentAt`, `nextDueAt`, `blockedUntil`, `errorCount`, `lastError`.
  - `settings`: `id=1`, `cityName DEFAULT 'São Paulo'`, `lat DEFAULT -23.5505`, `lon DEFAULT -46.6333`, `garminKeyExpiresOn`, `garminAuthError INTEGER DEFAULT 0`, `backfillDailyYears DEFAULT 2`.
- Mapeadores (puros, entrada = JSON das fixtures):
  - `mapActivity(dto: unknown): ActivityRow`
  - `mapDailySummaries(json: unknown): DailyPatch[]` · `mapSleep` · `mapHrv` · `mapBodyBattery` · `mapVo2max` — cada um devolve `DailyPatch = { date: string } & Partial<DailyRow>` só com as colunas daquele fluxo.
  - `upsertDailyPatches(db: DB, patches: DailyPatch[]): Promise<void>` — `INSERT … ON CONFLICT(date) DO UPDATE` só das colunas presentes, em um `db.batch`.

- [ ] **Step 1: Testes que falham** (`map.test.ts`, valores lidos das fixtures):
  - `mapActivity keeps hr zones, load and fastest splits` — compara com os campos da fixture.
  - `mapActivity returns nulls for strength activity without GPS/HR` — DTO derivado da fixture com `startLatitude`, `averageHR`, `fastestSplit_*` removidos → `startLat === null`, `avgHr === null`.
  - `mapBodyBattery sets bbLatest to the last reading of the day`.
  - `mapSleep stage seconds sum within 60 s of total`.
  - `upsertDailyPatches does not wipe columns from other streams` — grava sono, depois HRV para a mesma data → `sleepTotalS` preservado.
- [ ] **Step 2:** FAIL. **Step 3:** `schema.ts`, `drizzle-kit generate`, mapeadores. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: d1 schema and garmin mappers`

---

### Task 4: Agendador de sincronização (puro)

**Files:**
- Create: `src/shared/metrics-config.ts` (bloco `SYNC`), `src/worker/sync/streams.ts`, `src/worker/sync/scheduler.ts`
- Test: `tests/worker/scheduler.test.ts`

**Interfaces:**
- Produces:
  - `type GarminStream = 'activities' | 'daily' | 'sleep' | 'hrv' | 'body_battery' | 'vo2max'`
  - `SYNC = { recentDays: 3, intervalsMin: { activities: 60, daily: 180, sleep: 180, hrv: 180, body_battery: 180, vo2max: 720 }, windowDays: { daily: 365, sleep: 31, hrv: 31, body_battery: 31, vo2max: 31 }, activitiesPageSize: 99, recentActivitiesLimit: 20, weatherPerRun: 5, tokenRefreshMarginMin: 10, backoffBaseMin: 15, backoffMaxMin: 1440 }`
  - `BACKFILL_ORDER: GarminStream[] = ['activities','daily','sleep','hrv','body_battery','vo2max']`
  - `type SyncTask = { kind: 'recent'; stream: GarminStream } | { kind: 'backfill'; stream: 'activities'; start: number } | { kind: 'backfill'; stream: Exclude<GarminStream,'activities'>; from: string; to: string } | { kind: 'activity_weather' }`
  - `pickTask(states: StreamState[], now: Date, floorDate: string, authError: boolean): SyncTask`
  - `nextBackoff(errorCount: number, now: Date): Date` = `now + min(15·2^(errorCount-1), 1440)` min.

Regras de `pickTask` (spec §8.2): `authError` → `{kind:'activity_weather'}`. Streams com `blockedUntil > now` são ignorados. Recente devido = `nextDueAt == null || nextDueAt <= now`; escolhe o de `nextDueAt` mais antigo (`null` primeiro, empate pela ordem de `BACKFILL_ORDER`). Senão, primeiro stream de `BACKFILL_ORDER` com `!backfillDone`: atividades → `start = Number(backfillCursor ?? 0)`; diários → `to = backfillCursor ? dia anterior ao cursor : hoje − recentDays − 1`, `from = max(to − windowDays + 1, floorDate)`. Senão `activity_weather`.

- [ ] **Step 1: Testes que falham:**
  - `fresh state picks recent activities first`.
  - `when nothing is due picks backfill of the first unfinished stream in order`.
  - `daily backfill window is 365 days ending before cursor and never before floor` — cursor `2025-06-01`, floor `2024-11-18` → `{from:'2024-11-18', to:'2025-05-31'}`.
  - `sleep backfill window is 31 days`.
  - `blocked stream is skipped until blockedUntil`.
  - `auth error returns activity_weather`.
  - `nextBackoff caps at 24h` — `errorCount=10` → +1440 min.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: sync scheduler`

---

### Task 5: Executor de sincronização, cron e rotas de sync

**Files:**
- Create: `src/worker/sync/runner.ts`, `src/worker/routes/sync.ts`; Modify: `src/worker/index.ts` (export `scheduled`)
- Test: `tests/worker/runner.test.ts`

**Interfaces:**
- Consumes: `pickTask`, `nextBackoff` (Task 4); `createGarminClient`, `GarminAuthError` (Task 2); mapeadores (Task 3); `syncActivityWeather` (Task 7 — até lá, stub que retorna `0`).
- Produces:
  - `runOneUnit(env: Env, now?: Date, fetchImpl?: typeof fetch): Promise<{ task: SyncTask; written: number; error?: string }>`
  - `GET /api/sync/status → SyncStatusDTO = { streams: { stream, backfillDone, progressPct, lastRecentAt, lastError }[]; authError: boolean; keyExpiresOn: string | null }` (`progressPct` diários = dias cobertos / dias até o floor; atividades = 100 se done senão 50).
  - `POST /api/sync/run → mesmo retorno de runOneUnit` (sem expor erro bruto da Garmin além da mensagem).

Comportamento: recente de atividades = `search/activities?start=0&limit=20`; recente diário = `[hoje−3, hoje]`. Backfill de atividades: página com `limit=99`; `< 99` itens → `backfillDone=1`. Backfill diário: resposta vazia/204 ou `from == floorDate` → `backfillDone=1`. Sucesso zera `errorCount`, define `nextDueAt = now + intervalo` (só para `recent`). Erro → `errorCount++`, `blockedUntil = nextBackoff`. `GarminAuthError` → `settings.garminAuthError = 1`; o próximo sucesso de token zera.

- [ ] **Step 1: Testes que falham** (D1 real do pool, fetch mockado servindo fixtures):
  - `first run fetches recent activities and stores them`.
  - `activities backfill marks done when page has fewer than 99 items`.
  - `401 on token sets authError and next run makes no garmin request`.
  - `500 from garmin sets blockedUntil 15 min ahead and increments errorCount`.
  - `each run makes at most one garmin data request` (conta chamadas do fetch mock, exceto token).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Rodar dev com `.dev.vars` real, disparar o handler agendado (endpoint de teste de scheduled do `@cloudflare/vite-plugin` ou `wrangler dev --test-scheduled`) 3×, conferir linhas no D1 local e `/api/sync/status`.
- [ ] **Step 6: Commit** `feat: sync runner and cron`

---

### Task 6: Métricas derivadas (funções puras)

**Files:**
- Create: `src/shared/metrics-config.ts` (blocos restantes), `src/shared/{sports.ts,dates.ts,format.ts}`, `src/shared/metrics/{load.ts,riegel.ts,efficiency.ts,race.ts,heat.ts,body.ts}`
- Test: `tests/shared/*.test.ts`

**Interfaces:**
- Config: `LOAD = { acuteDays: 7, chronicDays: 28, minHistoryDays: 21, recoveryBelow: 0.8, maintenanceBelow: 1.0, productiveUpTo: 1.3 }` · `RIEGEL = { exponent: 1.06, windowWeeks: 6, minWholeRunM: 5000 }` · `EF = { minRunM: 3000 }` · `RACE = { halfMarathonM: 21097.5, paceToleranceSPerKm: 5, longRunDays: 28, resultMinFraction: 0.95 }` · `HEAT = { hotMinC: 25, mildMinC: 12, mildMaxC: 22, minRunsPerGroup: 5 }`.
- `sportGroupOf(typeKey: string): 'running' | 'strength' | 'cycling' | 'other'` — running: `running, treadmill_running, trail_running, track_running`; strength: `strength_training`; cycling: `cycling, indoor_cycling, virtual_ride, mountain_biking, road_biking, gravel_cycling`.
- `weekStart(localIso: string): string` (segunda, `YYYY-MM-DD`, a partir de `startLocal`, sem conversão de fuso).
- `formatPace(sPerKm: number): string` (`313 → "5:13"`), `formatDuration(s: number): string` (`6600 → "1:50:00"`), `paceFromTarget(targetS: number, distanceM: number): number`.
- `loadStatus(loads: { date: string; load: number }[], today: string, firstDataDate: string | null): { acute: number; chronicWeekly: number; ratio: number | null; label: 'recovery' | 'maintenance' | 'productive' | 'overload' | 'insufficient' }`
- `riegel(timeS: number, distM: number, targetM: number): number`
- `raceEstimate(runs: RunEffortInput[], asOf: string, targetM: number): number | null` onde `RunEffortInput = { startLocal: string; distanceM: number; durationS: number; fastest5kS: number | null; fastest10kS: number | null; fastest21kS: number | null }` (esforços de spec §9.2; `fastest21k` usa 21098 m).
- `weeklyEstimates(runs, weeks: string[], targetM): { weekStart: string; estimateS: number | null }[]` (janela = 6 semanas terminando no domingo de cada semana).
- `efficiency(avgSpeedMps: number, avgHr: number): number` = `avgSpeedMps*60/avgHr`; `weeklyEfficiency(runs, weeks): { weekStart; ef: number | null }[]` (mediana, corridas ≥ 3000 m com FC).
- `raceCard(race, runs, today): RaceCardDTO` (tipo em `api-types.ts`: `daysLeft`, `targetS`, `targetPaceS`, `estimateS`, `estimate4wAgoS`, `longestRunM`, `kmAtTargetPaceThisWeek`, `weekly: { weekStart; estimateS; ef }[]`).
- `matchRaceResult(race, runs): { activityId: number; resultS: number } | null` (corrida no dia da prova com distância ≥ 95 %).
- `heatInsight(runs: { tempC: number | null; avgSpeedMps; avgHr }[]): { hot: GroupStats; mild: GroupStats } | { insufficient: true }`.
- `bodyDeltas(measurements: BodyRow[], field: keyof BodyRow): { latest: number | null; vsPrevious: number | null; vs3Months: number | null; series: { date; value }[] }` (vs3Months = medição mais próxima de 91 dias antes da última, tolerância ±21 dias).

- [ ] **Step 1: Testes que falham** (valores exatos):
  - `riegel(1500, 5000, 21097.5)` ≈ `6900` (`toBeCloseTo(6900, -1)`); `riegel(3000, 10000, 21097.5)` ≈ `6619`.
  - `raceEstimate picks the best (lowest) prediction and ignores runs older than 6 weeks`.
  - `raceEstimate falls back to whole run only when >= 5000 m and no fastest splits`.
  - `loadStatus` com aguda 350 e 28 dias somando 1120 → `ratio 1.25`, `productive`; aguda 210 → `0.75`, `recovery`; ratio 1.0 → `productive`; 0.9 → `maintenance`; 1.4 → `overload`; 20 dias de histórico → `insufficient`.
  - `efficiency(3.0, 150)` = `1.2`.
  - `formatPace(paceFromTarget(6600, 21097.5))` = `"5:13"`; `formatDuration(6600)` = `"1:50:00"`.
  - `kmAtTargetPaceThisWeek counts runs at target + 5 s/km and excludes slower` (pace 318 conta, 319 não).
  - `weekStart('2026-11-15T23:30:00')` = `'2026-11-09'` (domingo fica na semana iniciada segunda 09) — Review Focus 4.
  - `matchRaceResult` acha corrida de 21,0 km no dia; ignora 15 km.
  - `heatInsight` com 4 corridas quentes → `insufficient`.
  - `bodyDeltas` com 1 medição → `vsPrevious null`, `vs3Months null`; medição sem `fatPct` → série sem ponto, sem `NaN` — Review Focus 5.
  - `sportGroupOf('treadmill_running')` = `running`; `'yoga'` = `other`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: derived metrics`

---

### Task 7: Clima (Open-Meteo) e índice outdoor

**Files:**
- Create: `src/worker/weather/openmeteo.ts`, `src/shared/metrics/outdoor.ts`, `src/worker/routes/weather.ts`; Modify: `src/worker/sync/runner.ts` (trocar stub)
- Test: `tests/shared/outdoor.test.ts`, `tests/worker/weather.test.ts`

**Interfaces:**
- `OUTDOOR = { apparentMin: 8, apparentMax: 18, perDegreeOut: 4, dewMax: 16, perDewDegree: 5, windMaxKmh: 20, perKmh: 2, rainProbMax: 30, perRainPct: 1, uvFrom: 6, perUv: 5, preSunriseH: 1, windowMinScore: 70, minWindowH: 1, badgeGreat: 80, badgeGood: 60 }`
- `hourScore(h: HourWeather): number` — `100 − 4·(graus fora de 8–18 da sensação) − 5·max(0, orvalho−16) − 2·max(0, vento−20) − 1·max(0, chuva%−30) − 5·max(0, uv−5)` quando `uv ≥ 6`, limitado a 0–100.
- `bestWindow(hours: HourWeather[], sunrise: string, sunset: string): { start: string; end: string; summary: string } | null` — maior bloco contínuo ≥ 1 h com score ≥ 70 entre `sunrise − 1h` e `sunset`, nas próximas 24 h; `summary` no formato `"Ideal entre 06:00 e 08:00 — 19 °C, vento leve, UV baixo"` (vento leve < 10 km/h, moderado < 20, forte ≥ 20; UV baixo < 3, moderado < 6, alto ≥ 6; temperatura = média arredondada do bloco).
- `badge(score: number): 'great' | 'good' | 'poor'`.
- `fetchForecast(lat, lon, fetchImpl): Promise<ForecastDTO>` (variáveis de spec §8.3, `timezone=America/Sao_Paulo`, `forecast_days=7`).
- `geocode(q, fetchImpl): Promise<{ name; admin1; country; lat; lon }[]>` (`language=pt`, `count=5`).
- `weatherAt(lat, lon, startUtc: string, now: Date, fetchImpl): Promise<ActivityWeatherRow | null>` — até 90 dias atrás via `forecast` + `past_days`; mais antigo via `archive-api`; pega a hora de início. (Confirmar no momento o limite de `past_days`.)
- `syncActivityWeather(db, now, fetchImpl): Promise<number>` — até `SYNC.weatherPerRun` atividades com lat/lon e sem linha em `activity_weather`.
- `GET /api/weather → { current; hourly24: (HourWeather & { score })[]; daily7; window; badge; fetchedAt }`, cache em `weather_cache` por 30 min.
- `GET /api/geocode?q=`.

- [ ] **Step 1: Testes que falham:**
  - `hourScore` sensação 13, orvalho 10, vento 10, chuva 0, uv 2 → `100`; sensação 20 → `92`; orvalho 18 → `90`; uv 7 → `90`.
  - `bestWindow` com horas 06–08 boas e o resto ruim → `start '06:00'`, `end '08:00'`, `summary` exato.
  - `bestWindow` ignora horas de noite mesmo com score alto.
  - `bestWindow` sem bloco ≥ 1 h → `null`.
  - `weather route serves cache within 30 min` (2 chamadas → 1 fetch).
  - `weatherAt uses archive for activity 200 days old`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: open-meteo weather, outdoor index, activity weather`

---

### Task 8: API do painel, CRUDs e proteção Access

**Files:**
- Create: `src/worker/auth/access.ts`, `src/worker/routes/{overview,analysis,activities,body,races,settings}.ts`; Modify: `src/shared/api-types.ts`
- Test: `tests/worker/api.test.ts`, `tests/worker/access.test.ts`

**Interfaces:**
- `accessMiddleware` (Hono): se `DEV_BYPASS_ACCESS === 'true'` passa; senão valida `Cf-Access-Jwt-Assertion` com `jose.jwtVerify` contra `https://${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs` (JWKS em cache de módulo) e `audience = CF_ACCESS_AUD`; falha → 401. Aplica-se a `/api/*` exceto `/api/health`.
- `type Period = '7d' | '30d' | '90d' | '1y'`; `type SportFilter = 'all' | 'running' | 'strength' | 'cycling'`.
- `GET /api/overview → OverviewDTO = { greetingName: null; race: RaceCardDTO | null; training: { weeklyVolume: { weekStart; running; cycling; strength; other; movingAvg4w }[] (12 semanas, km; força em minutos à parte); load: LoadStatus; efficiency: { weekStart; ef }[] }; body: { latestAt: string | null; daysSince: number | null; main: Record<'weightKg'|'fatPct'|'muscleKg'|'visceralFat', BodyDelta>; others: Record<string, BodyDelta> }; vitals: { bodyBattery: { latest; at; vs7dAvg }; sleep: { totalS; score; deepS; lightS; remS; awakeS; date }; restingHr: { value; series14d }; hrv: { value; weeklyAvg; status; series14d }; vo2max: { value; date } }; sync: SyncStatusDTO }`
- `GET /api/analysis?period&sport → { volume: same shape as weeklyVolume no período; paceVsHr: { date; paceS; avgHr }[] (só corrida); zones: { z1S..z5S }; heat: ReturnType<typeof heatInsight> (sobre todo o histórico de corridas, ignora o período) }`
- `GET /api/activities?period&sport&cursor → { items: ActivityListItem[]; nextCursor: string | null }` (20 por página, ordem desc; item inclui clima de `activity_weather`). `GET /api/activities/:id` → linha + detalhe (busca `activity/{id}` na Garmin se não estiver em `activity_details`, salva).
- `GET/POST /api/body`, `PUT/DELETE /api/body/:id` (Zod: `weightKg` 20–300 obrigatório; demais opcionais com faixas plausíveis).
- `GET/POST /api/races`, `PUT/DELETE /api/races/:id` (aceita `targetS` **ou** `targetPaceS`; converte com `paceFromTarget`). Ao listar, preenche `resultS` via `matchRaceResult` se vazio e data passada; prova passada vira `done`.
- `GET/PUT /api/settings` (`cityName`, `lat`, `lon`, `garminKeyExpiresOn`, `backfillDailyYears`).

- [ ] **Step 1: Testes que falham:**
  - `api rejects request without Access JWT when bypass is off` → 401; `health is public`.
  - `overview on empty database returns nulls and empty arrays, no NaN` — `JSON.stringify` não contém `NaN`/`null` em números agregados de volume (zeros) — Review Focus 2.
  - `overview race card appears only for active race`.
  - `activities filter sport=running excludes strength`.
  - `POST /api/body without weightKg → 400`; `with only weightKg → 201`.
  - `POST /api/races with targetPaceS 313 stores targetS ≈ 6604`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (agregações em SQL; JS só nas funções de Task 6). **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: dashboard api, crud and access auth`

---

### Task 9: Base da interface (design system, shell, barra superior)

**Files:**
- Create: `packages/ui/src/styles/tokens.css` (completo), componentes shadcn em `packages/ui/src/components/`, `src/web/{router.tsx,query.ts,api.ts}`, `src/web/routes/__root.tsx`, `src/web/features/topbar/*`
- Test: `tests/web/topbar.test.tsx`

**Interfaces:**
- Tokens CSS (`:root` escuro por padrão; `[data-theme=light]` preparado): `--bg #09090B`, `--surface #111113`, `--border rgba(255,255,255,0.08)`, `--z1..--z5`, cores de status de carga e badge outdoor.
- `useGlobalFilters(): { period: Period; sport: SportFilter; setPeriod; setSport }` — guardados na URL (search params do TanStack Router).
- `api.ts`: `getOverview()`, `getAnalysis(period, sport)`, `getActivities(...)`, `getWeather()`, `postSyncRun()`, CRUDs; QueryClient com persistência em IndexedDB (`@tanstack/react-query-persist-client` + `idb-keyval`), `maxAge` 7 dias.
- `TopBar`: saudação por hora (“Bom dia/Boa tarde/Boa noite”), filtros, status de sync (última sync + % de backfill + botão “Sincronizar agora”), clima compacto + badge, banner de chave inválida ou expirando em ≤ 14 dias.

- [ ] **Step 1: Testes que falham:** `shows expiry banner when key expires in 10 days`; `changing period updates URL search param`; `greeting is 'Bom dia' at 07:00`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Ver no navegador (preview) em 1440 px e 390 px.
- [ ] **Step 6: Commit** `feat: ui foundation and top bar`

---

### Task 10: Seções do topo — prova e evolução

**Files:**
- Create: `src/web/features/race/RaceCard.tsx`, `src/web/features/evolution/{TrainingEvolution.tsx,BodyEvolution.tsx}`, `src/web/routes/index.tsx` (montagem inicial)
- Test: `tests/web/race-card.test.tsx`, `tests/web/body-evolution.test.tsx`

**Interfaces:** Consome `OverviewDTO.race`, `.training`, `.body`. Layout e conteúdo = spec §10.3 itens 2–3 (os dois esboços). Gráfico da prova: linha da estimativa vs. linha horizontal do alvo + EF em eixo secundário. Valores derivados com rótulo “estimativa”.

- [ ] **Step 1: Testes que falham:** `race card shows 'faltam 47 dias', '1:50:00 · 5:13/km'`; `race card hidden when race is null`; `body evolution shows '—' for vs3Months when null`; `body evolution shows 'última há 3 dias'`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** conferir no navegador com dados do D1 local.
- [ ] **Step 6: Commit** `feat: race card and evolution sections`

---

### Task 11: Vitais e análise de performance

**Files:**
- Create: `src/web/features/vitals/*`, `src/web/features/analysis/{VolumeChart.tsx,PaceVsHrChart.tsx,ZonesChart.tsx}`
- Test: `tests/web/vitals.test.tsx`

**Interfaces:** Consome `OverviewDTO.vitals` e `GET /api/analysis`. Conteúdo = spec §10.3 itens 4–5. Zonas com cores Z1–Z5 dos tokens. Análise respeita `useGlobalFilters`.

- [ ] **Step 1: Testes que falham:** `sleep card renders stage bar proportional to seconds`; `vitals show '—' when value null`; `zones chart uses z1..z5 colors in order`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** navegador 1440/390 px.
- [ ] **Step 6: Commit** `feat: vitals and performance analysis`

---

### Task 12: Clima e histórico de atividades

**Files:**
- Create: `src/web/features/weather/{Hourly24.tsx,Daily7.tsx,HeatInsight.tsx}`, `src/web/features/activities/{ActivityList.tsx,ActivityDrawer.tsx}`
- Test: `tests/web/activities.test.tsx`

**Interfaces:** Consome `GET /api/weather`, `GET /api/activities`, `GET /api/activities/:id` e `heat` de `GET /api/analysis`. Conteúdo = spec §10.3 itens 6–7. Desktop: tabela; < 768 px: cards. Drawer: `Sheet` lateral no desktop, de baixo no celular; mostra melhores trechos, `splitSummaries` por tipo e zonas. Corrida mostra pace; ciclismo km/h; força duração + FC.

- [ ] **Step 1: Testes que falham:** `cycling row shows km/h not pace`; `activity without weather shows '—'`; `clicking a row opens drawer with fastest 5 km`; `hourly timeline highlights window hours`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (paginação infinita com `nextCursor`). **Step 4:** PASS. **Step 5:** navegador.
- [ ] **Step 6: Commit** `feat: weather section and activity history`

---

### Task 13: Telas de composição, provas e configurações

**Files:**
- Create: `src/web/routes/{body.tsx,races.tsx,settings.tsx}`, `src/web/features/{body,races,settings}/*`
- Test: `tests/web/body-form.test.tsx`, `tests/web/race-form.test.tsx`

**Interfaces:** CRUDs da Task 8. Formulário da balança: 11 campos na ordem da caixa Relaxmedic (peso, % gordura, gordura visceral, IMC, massa muscular, massa óssea, TMB, idade corporal, % água, músculo esquelético, % proteína) + data/hora (padrão agora) + observação; `inputMode="decimal"`, vírgula aceita como separador. Provas: nome, data, distância (padrão meia), tempo-alvo **ou** pace-alvo (o outro atualiza ao digitar); lista de passadas com alvo vs. resultado. Configurações: busca de cidade (geocode), validade da chave, status detalhado do sync.

- [ ] **Step 1: Testes que falham:** `body form accepts '74,2' as 74.2`; `body form submits with only weight`; `typing target 1:50:00 fills pace 5:13`; `typing pace 5:13 fills target 1:50:04` (`313 × 21.0975 = 6603,5 → 6604 s`).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** navegador 390 px (formulário da balança).
- [ ] **Step 6: Commit** `feat: body, races and settings screens`

---

### Task 14: PWA e acabamento mobile

**Files:**
- Modify: `vite.config.ts` (`vite-plugin-pwa`), `index.html`; Create: `public/icons/*` (192, 512, maskable 512, `apple-touch-icon` 180)
- Test: `tests/web/pwa.test.ts`

**Interfaces:** manifest `name: "Sports"`, `short_name: "Sports"`, `display: "standalone"`, `background_color`/`theme_color: "#09090B"`, `start_url: "/"`. `<link rel="manifest" crossorigin="use-credentials">`. Service worker: precache do app; **não** cacheia `/api/*` (dados vêm do persister do Query). Indicador “dados de HH:MM” quando offline; formulários desabilitados offline. Safe areas (`env(safe-area-inset-*)`), alvos ≥ 44 px.

- [ ] **Step 1: Teste que falha:** `index.html manifest link has crossorigin=use-credentials` (lê o HTML gerado no build).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** `pnpm build && pnpm preview`; Lighthouse/DevTools → instalável; desligar rede → app abre com últimos dados e aviso.
- [ ] **Step 6: Commit** `feat: installable pwa and offline`

---

### Task 15: README, deploy e verificação ponta a ponta

**Files:**
- Create: `README.md`, `apps/sports/.dev.vars.example` (completo)

- [ ] **Step 1:** README em pt-BR: criar chave Garmin (Connect Web → Personal API Key), `.dev.vars`, `pnpm install`, `pnpm --filter sports dev`, `wrangler login`, `wrangler d1 create sports-db` (colar id no `wrangler.jsonc`), `wrangler d1 migrations apply sports-db --remote`, `wrangler secret put GARMIN_PERSONAL_API_KEY`, ativar Access na aba Access do Worker (sessão de 1 mês), definir `CF_ACCESS_TEAM_DOMAIN`/`CF_ACCESS_AUD`, `pnpm --filter sports deploy`, instalar no celular, trocar a chave quando expirar.
- [ ] **Step 2:** `pnpm -r test` → tudo PASS; `pnpm -r build` sem erros de tipo.
- [ ] **Step 3 (com o dono):** deploy, Access ligado, abrir pelo celular, instalar, fazer login dentro do app instalado, ver backfill avançando em `/api/sync/status`; no painel da Cloudflare conferir CPU por execução do cron (meta < 10 ms).
- [ ] **Step 4: Commit** `docs: readme and deploy guide`
