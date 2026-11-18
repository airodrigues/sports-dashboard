# Dashboard Pessoal de Performance (Garmin + Clima + Composição Corporal) — Design

**Data:** 2026-11-18 · **Status:** aguardando aprovação

Este documento serve como especificação de construção e também como o "prompt detalhado" pedido no início: entregue a qualquer IA ou desenvolvedor, deve ser suficiente para construir o produto sem voltar ao dono.

Legenda: **[decidido]** = escolha do dono · **[minha decisão]** = proposta do Claude, aceita implicitamente, pode ser revista.

---

## 1. Intenção e porquê

Uso **pessoal** (um único usuário). O objetivo principal é **ter visibilidade de tudo que fiz e faço de atividade física** e de como estou evoluindo. Corro em média **duas meias maratonas por ano** e quero acompanhar se a preparação está me levando ao tempo-alvo. Também quero acompanhar minha **composição corporal** (balança de bioimpedância, medida semanal). O clima entra como apoio: melhores janelas para treinar e clima registrado em cada treino.

É o primeiro módulo de um **hub pessoal** que depois terá outros segmentos (finanças, trabalho), que devem ficar **separados**.

## 2. Objetivos

1. Histórico completo e navegável das atividades do relógio Garmin.
2. Topo da tela com **evolução nos treinos** e **evolução da composição corporal** [decidido].
3. **Modo prova**: cadastrar prova com data e tempo-alvo, contador regressivo e acompanhamento semanal da preparação [decidido].
4. **Composição corporal** por digitação manual, cadência semanal [decidido].
5. Indicadores vitais (Body Battery, sono, FCR, HRV, VO2max, carga).
6. Clima atual, previsão e **janela ideal para treinar ao ar livre**.
7. Visual moderno, bonito, dark-mode-first e responsivo (ultrawide até celular), **instalável no celular como app (PWA)**.
8. Rodar **inteiro no plano gratuito** da Cloudflare [decidido].

## 3. Não-objetivos (v1)

- Enviar treinos/rotas para o relógio (a API pessoal não permite).
- Processar arquivos FIT (custo de CPU; ver §8.4).
- Importação de CSV/JSON manual, ou upload de PDF da balança com extração automática.
- Multiusuário, cadastro, planos, cobrança.
- Módulos de finanças e trabalho (só deixar a estrutura pronta para eles).
- Modo "mock por padrão". Dados falsos existem apenas como fixtures de teste.

## 4. Anti-objetivos (seria fracasso mesmo funcionando)

- Dados de saúde acessíveis publicamente sem login.
- A chave da Garmin aparecer no código, no repositório, no navegador ou em logs.
- Números calculados por nós (estimativa de prova, status de carga) apresentados como se fossem números oficiais da Garmin. Todo valor derivado é rotulado como "estimativa".
- Estourar o plano gratuito de forma que o painel pare de funcionar.

## 5. Restrições

### 5.1 Garmin Connect Personal API

Fonte: Swagger oficial (consultado em 2026-11-18), exceto onde marcado *(fonte secundária)*.

- Servidor: `https://personal.connectapi.garmin.com`.
- Autenticação (página oficial da Personal API): `POST /personalapitoken-service/personal-api/personal-api-key/token` com header `Authorization: ApiKey <chave>` → devolve um token JWT com `exp`. Validade ~24h e **ausência de refresh token** *(fonte secundária)*: pede-se outro quando expira.
- Chave: criada pelo dono em Garmin Connect Web → configurações → Personal API Key. Exibida uma única vez. Expira em 30/90/180/365 dias e só existe uma ativa por vez *(fonte secundária)*.
- **Somente leitura e somente por consulta** (sem webhooks).
- Uso exclusivamente pessoal (termos suplementares).
- Rate limit não publicado; a Garmin pode limitar sem aviso → ser conservador.

Endpoints usados (todos `GET`):

| Dado | Endpoint | Limite por chamada |
|---|---|---|
| Lista de atividades (já traz quase tudo que o painel usa) | `/activitylist-service/activities/search/activities?start&limit&startDate&endDate&activityType&sortOrder` | paginado, `limit` padrão 99 |
| Detalhe da atividade (só sob demanda, ao abrir o drawer) | `/activity-service/activity/{activityId}` | — |
| Tipos de atividade | `/activity-service/activity/activityTypes/simple` | — |
| Resumos diários (FCR, estresse, passos, Body Battery resumido) | `/usersummary-service/v2/dailysummaries?startDate&endDate` | 1 ano |
| Sono (fases, score) | `/sleep-service/sleep/dailySleepSummariesByDate?startDate&endDate` | 31 dias |
| HRV | `/hrv-service/hrv/daily/{fromDate}/{toDate}` | não documentado → usar 31 dias |
| Body Battery (com leituras do dia) | `/wellness-service/wellness/bodyBattery/reports/daily?startDate&endDate` | 31 dias |
| VO2max | `/metrics-service/metrics/maxmet/daily/{startDate}/{endDate}` | não documentado → usar 31 dias |
| Zonas de FC configuradas | `/biometric-service/heartRateZones/v2` | — |
| Perfil (fuso, unidades) | `/userprofile-service/userprofile/settings` | — |

Campos confirmados no item da **lista de atividades** (`SummarizedActivityDTO`), sem precisar de chamada por atividade: `activityId`, `activityName`, `activityType`, `startTimeLocal`/`startTimeGMT`, `distance`, `duration`, `movingDuration`, `averageSpeed`, `averageHR`/`maxHR`, `elevationGain`, `startLatitude`/`startLongitude`, `hrTimeInZone_1..5`, `activityTrainingLoad`, `aerobicTrainingEffect`/`anaerobicTrainingEffect`, `vO2MaxValue`, `avgRespirationRate`, `minTemperature`/`maxTemperature`, `lapCount`, `splitSummaries`, e os **melhores trechos dentro da atividade** `fastestSplit_1000`, `_5000`, `_10000`, `_21098`, `_42195`.

`splitSummaries` (`SplitSummaryDTO`) agrupa **por tipo de trecho** (`splitType`, `noOfSplits`: ex. corrida/caminhada/intervalo ativo), **não por km**. Splits por km não existem em JSON; só no arquivo FIT (fora do escopo).
Sono: `deepSleepSeconds`, `lightSleepSeconds`, `remSleepSeconds`, `awakeSleepSeconds`, `sleepScores`. HRV: `lastNightAvg`, `weeklyAvg`, baseline. Body Battery: `bodyBatteryValuesArray` (leituras ao longo do dia).

**Não existe na API:** Training Status, Training Readiness, carga aguda/crônica, previsão de prova. Os equivalentes são calculados por nós (§9).

O frescor dos dados depende do relógio sincronizar com o celular/Garmin Connect; o painel nunca é mais atual que isso.

### 5.2 Cloudflare Workers — plano gratuito

- 10 ms de **CPU** por execução (tempo esperando rede não conta); 50 subrequests por execução; 5 Cron Triggers por conta; 100 mil requisições/dia.
- D1 gratuito: 5 GB, 100 mil linhas gravadas/dia, 5 milhões lidas/dia, 10 bancos.
- Assets estáticos servidos pelo Worker não contam como execução *(a confirmar)*.
- O Cache API não funciona em domínios `*.workers.dev` *(a confirmar)* → cache fica no D1 de qualquer forma.
- Cloudflare Access protege o Worker inteiro, incluindo o endereço `*.workers.dev` (aba Access do Worker; documentação Cloudflare, ago/2026). Alternativa se necessário: domínio próprio.
- Caminho de saída: se algo não couber, o plano Workers Paid (US$ 5/mês) resolve sem mudança de código.

### 5.3 Open-Meteo

- Sem chave. Uso não comercial gratuito (limite diário amplo).
- Previsão: `https://api.open-meteo.com/v1/forecast`. Geocoding: `https://geocoding-api.open-meteo.com/v1/search`.
- Clima de treinos passados: `forecast` com `past_days` para os dias recentes e Historical Weather API (`archive-api.open-meteo.com/v1/archive`) para os antigos. O construtor confirma o limite atual de `past_days` e o atraso do arquivo histórico.

## 6. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **SPA (Vite + React) servida pelo Worker + API Hono no mesmo Worker** ✅ | Worker só devolve JSON → pouquíssima CPU, cabe no plano grátis; sem erros de hidratação; deploy único | Primeira carga um pouco maior (irrelevante para painel privado) |
| React Router v7 / TanStack Start com SSR no Worker | Template oficial Cloudflare; primeira pintura mais rápida | Renderizar o painel no servidor gasta a CPU que o plano grátis não tem |
| Next.js via OpenNext | Ecossistema conhecido (era a sugestão do `.md` original) | Adaptador extra, bundle maior, SSR caro, problemas de hidratação; benefícios (SEO) inúteis aqui |

**Escolhida: SPA + Hono no mesmo Worker** [minha decisão; o dono delegou a escolha da stack].

## 7. Stack

- **Monorepo** pnpm workspaces [minha decisão]:
  - `apps/sports` — Worker (Hono + Cron) + SPA deste módulo, com seu próprio `wrangler.jsonc` e seu próprio banco D1 (`sports-db`).
  - `packages/ui` — design system compartilhado (tokens, componentes shadcn/ui, wrappers de gráficos).
  - Futuro: `apps/finance`, `apps/work`, cada um com Worker e D1 próprios. Dados de áreas diferentes nunca no mesmo banco.
- **Frontend:** React + Vite + TypeScript, TanStack Router, TanStack Query, Tailwind CSS, shadcn/ui, Lucide, Recharts (via componentes de chart do shadcn). Locale pt-BR, unidades métricas, fuso `America/Sao_Paulo` (ou o do perfil Garmin).
- **Backend:** Hono no Worker, Drizzle ORM + D1, Cron Trigger, validação com Zod.
- **Auth:** Cloudflare Access (login por e-mail, gratuito) na frente do `*.workers.dev` do app. A API valida o header `Cf-Access-Jwt-Assertion` (defesa em profundidade).
- **Testes:** Vitest para toda a lógica pura (cálculos de §9, agendador de sync, parsers). Fixtures gravadas de respostas reais da Garmin, anonimizadas.
- **Ferramentas:** Wrangler como devDependency; D1 local no `wrangler dev`.

## 8. Arquitetura de dados e sincronização

### 8.1 Tabelas (D1)

- `activities`: id Garmin, tipo, nome, início (UTC e local), duração, distância, velocidade média, FC média/máx, elevação, `hrTimeInZone_1..5`, training load, training effect, VO2max da atividade, lat/lon de início, `fastestSplit_5000/10000/21098`, `splitSummaries` (JSON), JSON bruto do resumo.
- `activity_details`: cache do detalhe buscado sob demanda quando o drawer é aberto (JSON + `fetched_at`).
- `activity_weather`: id da atividade, temperatura, sensação, umidade, ponto de orvalho, vento, condição (código WMO) na hora de início.
- `daily_metrics`: data, FCR, média 7d de FCR, estresse, passos, Body Battery (mín/máx/carregado/drenado/último valor), sono (total, fases, score), HRV (noite, média 7d, status), VO2max.
- `body_composition`: data/hora, peso, % gordura, gordura visceral, IMC, massa muscular, massa óssea, TMB, idade corporal, % água, músculo esquelético, % proteína, observação.
- `races`: id, nome, data, distância (padrão 21,0975 km), tempo-alvo, local, status (ativa/concluída), tempo final (preenchido depois ou vinculado à atividade da prova).
- `settings`: cidade padrão (nome, lat, lon; padrão São Paulo), validade da chave Garmin (opcional, informada pelo dono), preferências.
- `sync_state`: um registro por fluxo (`activities`, `daily`, `sleep`, `hrv`, `body_battery`, `vo2max`, `activity_weather`): cursor do backfill, backfill concluído (sim/não), última atualização recente, próxima vez devida, último erro, contagem de erros.
- `garmin_token`: token atual e expiração.
- `weather_cache`: chave (lat, lon, tipo), payload, expira_em.

### 8.2 Sincronização incremental (respeitando o plano grátis)

- **Cron a cada 15 min** [minha decisão]. Cada execução faz **uma única unidade de trabalho**:
  1. Garante token válido (reusa o salvo; pede outro se faltar < 10 min).
  2. Escolhe a tarefa:
     - **Atualização recente devida?** Cada fluxo tem um intervalo próprio [minha decisão]: atividades a cada 1 h; sono, Body Battery, HRV e resumos diários a cada 3 h; VO2max a cada 12 h. Atualizar = rebuscar os **últimos 3 dias** (o relógio pode sincronizar atrasado) ou as atividades mais recentes. Se algum fluxo está devido, faz o mais atrasado.
     - **Nada devido?** Avança o **backfill** de um fluxo, uma janela por vez.
     - **Backfill terminado?** Busca clima de até 5 atividades sem clima.
  3. Faz **uma** chamada à Garmin (ou poucas, sempre bem abaixo de 50), grava com `batch` no D1 e atualiza `sync_state`.
- Assim os dados de hoje aparecem desde a primeira hora, e o backfill usa os intervalos livres (a maioria das execuções).
- **Backfill** [minha decisão]: atividades de **todo o histórico**, 99 por página (permite comparar preparações de anos anteriores); métricas diárias dos **últimos 2 anos**, em janelas no limite de cada endpoint. A duração depende do volume de histórico; o painel mostra o progresso. Profundidade configurável em `settings`.
- Falhas: backoff exponencial por fluxo; 401 na troca de token → marca "chave inválida/expirada" e o painel mostra aviso.
- Botão "Sincronizar agora" no painel dispara uma unidade de trabalho imediata (mesma lógica).
- Endpoint `GET /api/sync/status`: progresso do backfill (%), última sincronização por fluxo, erros.

### 8.3 Clima ao vivo

- `GET /api/weather?lat&lon`: atual + horária 24h + diária 7 dias. Cache no D1 por 30 min.
- Variáveis: temperatura, sensação térmica, umidade, ponto de orvalho, vento e rajadas, UV, probabilidade e volume de chuva, código de condição, nascer/pôr do sol.
- Busca de cidade via Geocoding API; seleção salva em `settings`.

### 8.4 Orçamento de CPU

- Nenhum HTML é renderizado no Worker.
- Nenhum FIT é processado.
- Respostas grandes da Garmin: gravar só os campos usados + JSON bruto do resumo (não do detalhe completo de séries).
- Se uma unidade de trabalho estourar 10 ms de forma recorrente, reduzir a janela daquele fluxo (ex.: 31 → 7 dias).
- Agregações pesadas (séries semanais de 1 ano) feitas em SQL no D1, não em JS.

## 9. Métricas calculadas (todas rotuladas como "estimativa")

Constantes ajustáveis em um único arquivo (`apps/sports/src/shared/metrics-config.ts`).

### 9.1 Status de carga (substitui o Training Status da Garmin)

- Carga aguda = soma de `activityTrainingLoad` dos últimos 7 dias.
- Carga crônica = média semanal dos últimos 28 dias.
- Razão = aguda / crônica. Rótulos [minha decisão]: < 0,8 **Recuperação**, 0,8–1,0 **Manutenção**, 1,0–1,3 **Produtivo**, > 1,3 **Sobrecarga**.
- Menos de 21 dias de histórico → "dados insuficientes".

### 9.2 Estimativa de tempo de prova (Riegel)

- Esforços considerados: para cada corrida das últimas 6 semanas, os melhores trechos que a própria Garmin já calcula dentro da atividade (`fastestSplit_5000`, `_10000`, `_21098`); se ausentes, a corrida inteira quando ≥ 5 km.
- Para cada esforço: `T_prova = T × (D_prova / D)^1,06`.
- Estimativa = o **menor** tempo previsto (melhor esforço recente).
- Série semanal: a estimativa de cada semana usa a janela das 6 semanas anteriores a ela.
- Aviso na UI: "melhora quando você faz treinos fortes; corridas leves não mostram seu potencial".

### 9.3 Eficiência aeróbica

- Por corrida com FC: `EF = velocidade média (m/min) / FC média`.
- Série semanal = mediana do EF das corridas ≥ 3 km da semana. Subindo = evoluindo.

### 9.4 Indicadores do card de prova

- **Maior longão**: maior distância de corrida nos últimos 28 dias.
- **Km no pace-alvo**: soma da distância das corridas da semana (segunda a domingo) cujo pace médio ≤ pace-alvo + 5 s/km; quando `splitSummaries` tiver trechos de intervalo ativo com distância e duração, usar esses trechos em vez da corrida inteira [minha decisão].
- **Resultado da prova**: vinculado automaticamente à corrida no dia da prova com distância ≥ 95 % da distância da prova; editável manualmente.

### 9.5 Índice de condição outdoor

- Score 0–100 por hora, só entre nascer e pôr do sol (+ 1h de margem antes do nascer), penalizando: temperatura aparente fora de 8–18 °C, ponto de orvalho > 16 °C, vento > 20 km/h, probabilidade de chuva > 30 %, UV ≥ 6 [minha decisão; valores no arquivo de config].
- Janela ideal = maior bloco contínuo ≥ 1 h com score ≥ 70 nas próximas 24 h. Texto: "Ideal entre 06:00 e 08:00 — 19 °C, vento leve, UV baixo".
- Badge: Ótimo (≥ 80) / Bom (60–79) / Ruim (< 60) para a hora atual.

### 9.6 Insight calor vs. ameno

- Corridas agrupadas pela temperatura de `activity_weather`: **quente** ≥ 25 °C, **amena** 12–22 °C.
- Compara pace médio, FC média e EF entre os grupos. Mínimo 5 corridas em cada grupo, senão "dados insuficientes".

## 10. Interface

### 10.1 Direção visual

- Dark-mode-first (referências: Whoop, Linear, Vercel). Fundo `#09090B`/`#111113`, cards com borda `1px solid rgba(255,255,255,0.08)`, glassmorphism leve, `tabular-nums` em todos os números.
- Layout bento grid assimétrico com respiro.
- Zonas de FC: Z1 cinza, Z2 azul, Z3 verde, Z4 laranja, Z5 vermelho.
- Responsivo de ultrawide a celular. Skeletons em todo carregamento; estados vazios e de erro desenhados.
- Modo claro: não obrigatório na v1, mas tokens já preparados para ele.

### 10.2 Convenções [minha decisão]

- Semanas de segunda a domingo, no fuso local.
- Filtro de esporte por grupo de tipos Garmin: **Corrida** = running, treadmill, trail, track; **Força** = strength_training; **Ciclismo** = cycling, indoor/virtual, mountain, road, gravel. Outros tipos aparecem só em "Todos".
- Corrida mostra pace (min/km); ciclismo mostra velocidade (km/h); força mostra duração e FC.

### 10.3 Página principal (ordem de cima para baixo)

1. **Barra superior**: saudação contextual, filtro de período (`7D`, `30D`, `90D`, `1A`), filtro de esporte (`Todos`, `Corrida`, `Força`, `Ciclismo`), status de sincronização (última sync + % de backfill), clima atual compacto + badge outdoor. Aviso quando a chave Garmin estiver inválida ou a ≤ 14 dias de expirar.
2. **Card de prova** (só quando há prova ativa):
   ```
   ┌ Meia de SP · 12/abr ──────────────── faltam 47 dias ┐
   │ Alvo        1:50:00 · 5:13/km                        │
   │ Estimativa  1:53:40 · 5:23/km   (era 1:56:10 há 4 sem.) │
   │ Maior longão (últimas 4 sem.)  16 km                 │
   │ Km no pace-alvo esta semana    8 km                  │
   └──────────────────────────────────────────────────────┘
   ```
   + gráfico semana a semana: linha da estimativa (§9.2) vs. linha horizontal do alvo; linha secundária de EF (§9.3).
3. **Evolução** (duas colunas no desktop):
   - **Treinos**: volume semanal (distância, barras empilhadas por esporte + média móvel de 4 semanas), status de carga (§9.1), tendência de EF.
   - **Composição corporal** (cadência semanal; sem média móvel):
     ```
     ┌ Composição · última há 3 dias ──────────────────┐
     │ Peso 74,2 kg  ▼0,4 sem.  ▼1,8 em 3 meses  ╲_╱‾╲_ │
     │ Gordura 18,9% ▼0,3       ▼1,2              ╲__╲_ │
     │ Músculo 57,1 kg ▲0,1     ▲0,6              _/‾‾/ │
     │ Visceral 8    =          ▼1                ‾‾\__ │
     └──────────────────────────────────────────────────┘
     ```
     Indicadores principais: peso, % gordura, massa muscular, gordura visceral. Demais em detalhe expansível. Variação vs. medição anterior e vs. ~3 meses. Botão "Nova medição".
4. **Vitais (KPIs)**: Body Battery (último valor do dia + vs. média 7d), Sono (duração, score, barra de fases profundo/leve/REM/acordado), FCR & HRV (valor + sparkline 14 dias), VO2max & status de carga.
5. **Análise de performance** (respeita filtros globais): volume & consistência; pace vs. FC ao longo do tempo (dispersão ou linha dupla); distribuição de tempo em Z1–Z5 (barras horizontais).
6. **Clima**: linha do tempo das próximas 24 h (temperatura, umidade, ícone) com a janela ideal destacada; 7 dias; card do insight calor vs. ameno (§9.6).
7. **Atividades recentes**: tabela (data, título, ícone do esporte, distância, duração, pace, FC média, elevação, clima no horário). Clique abre **drawer lateral** com todos os dados da sessão, melhores trechos (1 km, 5 km, 10 km, 21 km), trechos por tipo (`splitSummaries`) e gráfico de zonas. Splits por km ficam fora da v1 (exigiriam FIT).

### 10.4 Outras telas

- **Composição corporal**: formulário de nova medição (todos os 11 campos da balança Relaxmedic Bodyscan Pro + data/hora + observação; só peso obrigatório), histórico em tabela, editar/excluir.
- **Provas**: criar/editar prova (nome, data, distância, tempo-alvo **ou** pace-alvo — um calcula o outro), lista de provas passadas com tempo-alvo vs. resultado, comparação entre preparações.
- **Configurações**: cidade padrão (busca), validade da chave Garmin, status detalhado da sincronização.

### 10.5 Celular e PWA [decidido: instalável no celular]

- **Instalável** como PWA (`vite-plugin-pwa`): manifest com nome, ícones (incluindo maskable e `apple-touch-icon`), `display: standalone`, cor de tema igual ao fundo escuro, splash.
- **Mobile-first de verdade**: no celular a ordem das seções é a mesma de §10.3, uma coluna; filtros globais num seletor compacto fixo no topo; tabela de atividades vira lista de cards; drawer vira bottom sheet; alvos de toque ≥ 44 px; respeitar safe areas (notch).
- **Formulário da balança pensado para o celular** (é onde a medição é digitada logo após pesar): teclado numérico decimal, campos em ordem igual à tela do app Fitdays, data/hora preenchidas com agora.
- **Abre sem internet** com os últimos dados vistos: service worker cacheia o app; respostas da API persistidas no IndexedDB (persistência do TanStack Query) e marcadas "dados de HH:MM". Escritas (nova medição, prova) exigem conexão na v1.
- **Convivência com o Cloudflare Access** (risco conhecido):
  - `<link rel="manifest" crossorigin="use-credentials">`, senão o manifest recebe redirecionamento de login e a instalação falha.
  - Duração de sessão do Access longa (ex.: 1 mês) para o app instalado não pedir login a cada abertura.
  - No iPhone, o app instalado não compartilha cookies com o Safari: o primeiro login acontece dentro do app instalado. Testar instalação + login no aparelho real logo no início da construção.
- Sem notificações push na v1.

## 11. Configuração e segredos

- `GARMIN_PERSONAL_API_KEY`: Worker secret (`wrangler secret put`) em produção; `.dev.vars` local (no `.gitignore`). Digitada pelo dono no terminal, nunca colada em chat ou commitada.
- `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`: para validar o JWT do Access.
- README explica: criar a chave na Garmin, configurar o secret, criar o D1, aplicar migrações, ativar o Access no workers.dev, rodar local e fazer deploy.

## 12. Passos que dependem do dono

1. Conta Cloudflare + `wrangler login` (navegador).
2. Digitar a chave Garmin no `wrangler secret put` e no `.dev.vars`.
3. Ativar o Cloudflare Access no painel (o README guia).

## 13. Deixado para o construtor

- **Primeira tarefa da construção**: trocar a chave por token, fazer uma chamada real a cada endpoint, gravar as respostas como fixtures (anonimizadas) e medir o tempo de CPU de processar cada uma. O desenho de tipos e a aposta no plano grátis dependem dessas formas reais.
- Ajustar os tipos ao formato real das respostas.
- Limite real de período dos endpoints de HRV e VO2max (começar com 31 dias).
- Limite atual de `past_days` do Open-Meteo e atraso do arquivo histórico.
- Detalhes de microinteração e animação dentro da direção visual de §10.1.
