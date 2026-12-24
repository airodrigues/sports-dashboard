# ![Sports Dashboard](./.github/capa.jpg)

Um painel para acompanhar treinos, provas e evolução corporal ao longo do tempo. A mesma instalação inclui uma área de finanças pessoais. Os dados de cada instalação ficam separados do código público.

**React · TypeScript · Cloudflare Workers · D1**

## Por onde começar

A [integração com o Garmin](apps/sports/src/worker/garmin/) alimenta o histórico esportivo. O [módulo Fitdays](apps/sports/src/shared/fitdays/) normaliza as medições de composição corporal. Para entender como os dados viram indicadores, explore os [cálculos de métricas](apps/sports/src/shared/metrics/).

## Organização do projeto

| Pasta | Responsabilidade |
| --- | --- |
| [Aplicativo](apps/sports/) | Interface, API e persistência dos dados |
| [Finanças](apps/sports/src/shared/finance/) | Regras financeiras do mesmo aplicativo e banco D1 |
| [Interface compartilhada](packages/ui/) | Componentes e padrões visuais |

Consulte o [índice de documentação](docs/INDEX.md) e as [opções de aparência](docs/APARENCIA.md).

## Como rodar o Sports

### Pré-requisitos

- Node 22+ e pnpm (`corepack enable`)
- Conta na Cloudflare (o plano gratuito basta)
- Chave da API pessoal da Garmin

### 1. Criar a chave da Garmin

1. Entre no [Garmin Connect](https://connect.garmin.com) pelo navegador.
2. Vá em **Configurações da conta → Personal API Key**, aceite os termos e escolha a validade (30, 90, 180 dias ou 1 ano).
3. Copie a chave na hora: ela aparece **uma única vez**. Só pode existir uma chave por vez; criar outra invalida a anterior.

> Nunca cole a chave em chats, issues ou no código. Ela só vai em `.dev.vars` (local) e no secret do Worker (produção).

### 2. Rodar localmente

```bash
pnpm install
cd apps/sports
cp .dev.vars.example .dev.vars      # depois edite e cole a chave em GARMIN_PERSONAL_API_KEY
pnpm wrangler d1 migrations apply sports-db --local
pnpm set-password                  # cria a senha de entrada (grava só o resumo em .dev.vars)
pnpm dev
```

Abra o endereço que o Vite mostrar e entre com a senha. Depois de trocar a senha, reinicie o `pnpm dev`.

- **Sincronizar na hora:** botão de atualizar no topo do painel (ou `POST /api/sync/run`).
- **Testar o cron localmente:** com o `pnpm dev` rodando, `curl "http://localhost:5173/cdn-cgi/handler/scheduled"`.
- **Gravar respostas reais da Garmin como dados de teste** (anonimizadas): `pnpm tsx scripts/capture-fixtures.ts`.
- **Dados de demonstração só no banco local:** `pnpm tsx scripts/seed-dev.ts && pnpm wrangler d1 execute sports-db --local --file=.wrangler/seed-dev.sql`.

### 3. Testes

```bash
cd apps/sports
pnpm test        # build + todos os testes (worker, métricas, interface, PWA)
pnpm typecheck
```

### 4. Publicar na Cloudflare

```bash
cd apps/sports
pnpm wrangler login
pnpm wrangler d1 create sports-db           # copie o database_id para wrangler.jsonc
pnpm deploy                        # build + envia a chave da Garmin e a senha como secrets + publica
```

### 5. Senha de entrada (obrigatório)

São dados de saúde. Sem senha configurada, a API responde **401 para tudo**.

- **Trocar a senha:** `pnpm set-password` (a digitação fica escondida). Trocar a senha desconecta todos os aparelhos; para manter, use `--keep-sessions`.
- **Publicar exige senha forte:** o `pnpm deploy` recusa a senha inicial e senhas com menos de 12 caracteres (`--allow-weak` força, se você tiver certeza).
- **Perdeu o celular:** `pnpm set-password` e `pnpm deploy`. O aparelho perde o acesso, e ao abrir online os dados guardados nele são apagados. Dados que já estavam no aparelho **offline** não podem ser recolhidos.
- A sessão dura 30 dias por aparelho e se renova sozinha com o uso. Depois de 5 erros, o mesmo endereço IP espera 15 minutos; depois de 100 erros em 1 hora, novos logins de qualquer lugar esperam (quem já está conectado continua).
- **Destravar o login na hora** (ex.: alguém forçou o bloqueio): `pnpm wrangler d1 execute sports-db --remote --command "DELETE FROM login_attempts"`.
- O `pnpm deploy` envia a senha atual de `.dev.vars`, aplica as migrações do banco e publica: a senha trocada no computador é a que vale no site.

### 6. Instalar no celular

- **Android (Chrome):** abra o endereço, entre com a senha, menu **⋮ → Instalar app**.
- **iPhone (Safari):** abra o endereço, toque em **Compartilhar → Adicionar à Tela de Início**. Abra o app pelo ícone e entre com a senha **dentro dele**: o app instalado não usa a sessão do Safari.

Sem internet, o app abre com os últimos dados vistos e avisa a hora deles.

### 7. Quando a chave expirar

Em **Configurações** do painel, informe a validade da chave: o painel avisa 14 dias antes. Se a Garmin recusar a chave, aparece um aviso e a sincronização pausa. Para trocar:

```bash
pnpm wrangler secret put GARMIN_PERSONAL_API_KEY
```

A sincronização volta sozinha na próxima hora (ou na hora, pelo botão de atualizar).

---

## Como funciona (resumo)

- **Sincronização:** um cron a cada 15 min faz **uma** unidade de trabalho por vez, para caber no plano gratuito (10 ms de CPU). Dados recentes têm prioridade (atividades a cada 1 h; sono, HRV, Body Battery e resumos a cada 3 h; VO2 máx. a cada 12 h). O histórico (todas as atividades e 2 anos de métricas) é carregado aos poucos nos intervalos livres.
- **Métricas próprias** (rotuladas como estimativa): status de carga (7 vs. 28 dias), estimativa de prova (Riegel sobre os melhores trechos das últimas 6 semanas), eficiência aeróbica e índice de condição outdoor. Todas as constantes estão em `apps/sports/src/shared/metrics-config.ts`.
- **Clima:** Open-Meteo (sem chave). O clima de cada treino vem do horário e local de início.
- **Limites da API da Garmin:** não existem Training Status, Training Readiness nem splits por km em JSON, e não dá para enviar treinos ao relógio.

---

[Mais projetos de Alexandre Iglesias Rodrigues](https://github.com/airodrigues)
