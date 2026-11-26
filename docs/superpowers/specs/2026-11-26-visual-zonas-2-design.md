# Visual "Zonas 2" em todo o app — design

**Status:** aguardando aprovação · **Data:** 26/11/2026 · **Base:** `main@7e4b42f` · **Branch:** `feat/zonas-2`

**Referência visual:** artifact "Zonas 2" (https://claude.ai/artifact/264W28v1NUjSAumRQGFZhy). O cartão **PainelOusado** é o mockup aprovado; a seção "O que muda da v1 para a v2" lista os itens 1 a 25 citados aqui; `project/tokens.json` tem todos os valores.

## Por quê

O dono aprovou uma evolução do visual Zonas: a mesma identidade, com mais cor, números maiores e um tema claro menos forte.
Entre duas variantes do Painel, escolheu a **B (ousada)**: a prova num bloco em degradê de zonas e um tile de cor por métrica.
Pediu três coisas além do mockup:

- aplicar em **todas** as telas do menu (Painel, Composição, Provas, Financeiro, Configurações), não só no Painel;
- mostrar os **passos**, que já são sincronizados da Garmin mas não aparecem em nenhuma tela;
- um **Gelo mais suave**, porque o claro atual cansa a vista.

A revisão também achou problemas de leitura que a v2 corrige, quase todos no Gelo (texto de status entre 2,1 e 3,6:1, hover do botão primário em 1,2:1, anel de foco abaixo de 3:1).

## Objetivo, não-objetivos e anti-objetivos

- **Objetivo:** o app inteiro na pele Zonas 2 variante B, nos dois temas, com o tile de Passos no Painel.
- **Não-objetivos:**
  - mudar métricas, cálculos, textos ou quais gráficos existem (a única informação nova é Passos);
  - redesenhar o ícone do app;
  - escolher degraus claros para as cores de dado (zonas, séries, marcas de status) no Gelo: pede o validador de dataviz e fica para depois;
  - meta de passos (o app não guarda uma).
- **Anti-objetivos:**
  - perder qualquer informação que existe hoje numa tela;
  - tile de cor (fundo na cor de uma métrica) no Financeiro: lá, cor continua significando só categoria de gasto. O herói em degradê, um por aba, é permitido: é a assinatura, não uma categoria;
  - texto abaixo de 4,5:1 em qualquer tema;
  - rolagem horizontal em 375 px ou quebra da instalação como PWA;
  - animação nova que rode com `prefers-reduced-motion`;
  - dado real do dono em teste, mock ou commit.

## Abordagens consideradas

1. **Tokens no lugar + variações nos componentes, tela por tela (escolhida).** Os valores de `packages/ui/src/styles/tokens.css` mudam, `Tile` ganha as variações novas, e cada tela é ajustada numa fase própria, tudo no branch. É como o visual Zonas foi feito, e a base já melhora todas as telas de uma vez (Gelo, contrastes).
2. **Tema paralelo ligado por chave.** Permitiria comparar v1 e v2 no app, mas dobra o CSS e a spec do Zonas já tinha decidido "sem tema paralelo". A comparação existe no artifact.
3. **Reescrever as telas de uma vez.** Deixa o app quebrado até o fim e impede conferir tela por tela.

O dono deixou o "como" comigo; a escolha da 1 é minha.

## O que foi decidido pelo dono

- Variante B do Painel, como no cartão PainelOusado.
- Gelo mais suave: fundo `#d2d8df`, tiles `#e4e8ec`, campos `#dbe0e6` (item 25).
- Passos no Painel (item 24).
- No Financeiro, tiles de número **neutros**; cor só nas categorias.
- Aplicar nas cinco telas do menu.
- "Pode aplicar" para a lista de mudanças 1 a 25 como um todo. Os itens não foram aprovados um a um; os que mais mudam o que se vê estão repetidos em "Minhas decisões" para conferência.

## A regra de cor da variante B

Três tipos de tile. Todo tile é de um tipo só.

| Tipo | Como é | Quando usar |
|---|---|---|
| **Herói** | Faixa em degradê de zonas (120°), texto e anel em `color-on-zones` (`#18131f` nos dois temas), número de 72 px | No máximo um por tela, na coisa que a tela existe para mostrar |
| **De cor** | Fundo = 18% da cor da métrica misturada a `color-surface`; borda = a mesma cor a 36%; chip de ícone = a cor a 40% com ícone em `color-ink`; número de 60 px | Tile de **um número só** (uma métrica) |
| **Neutro** | `color-surface`, borda `color-line` | Gráficos, tabelas, listas, formulários, tiles com vários números |

Regras que valem para os três:

- A linha de zonas de 2 px no topo dos tiles **sai** em todos (o herói carrega a assinatura).
- Dentro de tile de cor: texto neutro só em `color-ink` e `color-ink-2` (o `color-ink-3` não chega a 4,5:1 ali); barras, sparklines e marcadores em `color-ink` (segunda série em `color-ink-2`). A barra de fases do sono mantém as cores das fases, com a legenda.
- **Bom e ruim dentro de tile de cor continuam em cor:** as tintas de status (`color-good-ink`, `color-warn-ink`, `color-bad-ink`, `color-calm-ink`) valem ali, e é assim que `Delta`, o rótulo de carga e o selo do clima seguem como hoje, sem texto novo. Calculado sobre as seis lavagens: todas passam de 4,5:1 nos dois temas, menos duas no tom `amber` do escuro (`bad-ink` 4,39 e `calm-ink` 4,48). O tom `amber` usa então uma mistura menor no escuro (o construtor acha o valor, perto de 14%) e um teste garante 4,5:1 para as quatro tintas nos seis tons e nos dois temas.
- Dentro do herói: todo texto em `color-on-zones`, inclusive deltas e estados; hierarquia por tamanho e peso, não por cor. Os dois heróis que têm delta já dizem o sentido em palavras ou em número que se explica sozinho ("abaixo do alvo", pontuação que sobe); nenhum texto novo é preciso.
- A cor de um tile de cor é **decoração**: nunca é a única forma de identificar a métrica (título e ícone sempre presentes).

Tons disponíveis (prop `tone` do `Tile`): `blue` (`color-z2`), `green` (`color-z3`), `amber` (`color-battery-from`), `violet` (`color-other`), `pink` (`color-accent`), `calm` (`color-calm`).

## Tela por tela

### Painel

| Tile | Tipo |
|---|---|
| Prova (`RaceCard`) | **Herói.** A faixa em degradê leva o anel e os quatro números; o gráfico de evolução da estimativa fica abaixo, no mesmo tile, em fundo neutro |
| Convite para cadastrar prova (`RaceInvite`) | Neutro |
| Hoje para treinar ao ar livre (`TodayTile`) | De cor, `calm` |
| **Passos (novo)** | De cor, `blue` |
| Body Battery | De cor, `amber` |
| Sono | De cor, `violet` |
| FC de repouso e HRV | De cor, `pink` |
| VO2 máx. e carga | De cor, `green` (a régua de carga mantém o degradê de zonas) |
| Filtros, os três tiles de análise, Evolução nos treinos, Composição corporal (resumo), Próximas 24 horas, Calor e desempenho, Atividades | Neutros |

Com Passos, os tiles de métrica passam de quatro para cinco: arrumar em duas linhas sem tile órfão (sugestão: 4+4+4 e 6+6 no desktop).

**Ordem da página, como no mockup:** a prova (ou o convite) e "Hoje para treinar" no topo; depois os cinco tiles de métrica; depois o resto na ordem de hoje (filtros e os três tiles de análise, Evolução nos treinos, Composição, Próximas 24 horas, Calor e desempenho, Atividades). Hoje os filtros e a análise vêm antes da prova. A animação em cascata segue a nova ordem.

**Tile de Passos.** Mostra o total de hoje, sete barras e uma frase.

- As sete barras são hoje, em destaque (`color-ink`), e os 6 dias anteriores (a 35%).
- A frase diz só a média: "Média dos últimos 7 dias: 7.960." **Não** diz "acima" ou "abaixo": o total de hoje é parcial até a noite, e comparar às 9 h daria sempre "abaixo". (O mockup dizia "452 acima da média"; esta decisão corrige o mockup.)
- Sem leitura de hoje: travessão no número e a frase "Sem leitura de hoje."
- Dados: `daily_metrics.steps`. A API do painel ganha `vitals.steps: { today: number | null; avg7d: number | null; series7d: { date: string; value: number | null }[] }`. `series7d` são 7 entradas, de 6 dias atrás até hoje (hoje é parcial). `avg7d` é a média dos 7 dias **completos** antes de hoje, sem contar hoje; dias sem leitura ficam fora da média.

### Composição

| Tile | Tipo |
|---|---|
| Pontuação corporal (`ScoreCard`) | **Herói** (anel em `color-on-zones`) |
| Peso | De cor, `calm` |
| Gordura corporal | De cor, `pink` |
| Gordura subcutânea | De cor, `amber` |
| Massa muscular | De cor, `blue` |
| Desde…, Recomposição, Comparação, Corpo × treino, Segmentos, Ano a ano, Faixa de referência, Dados | Neutros |

Os tons seguem a cor que cada métrica já tem no código (`KPIS` em `BodyKpis.tsx`); Peso, que hoje é tinta neutra, recebe `calm`.

### Financeiro

- **Nenhum tile de cor.** Todos neutros.
- **Um herói por aba**, no número que responde a pergunta da aba: Visão geral → "Sobrou"; Cartão → "Total da fatura"; Conta e Panorama → o construtor escolhe o tile equivalente (o que diz quanto sobrou ou qual o saldo) e, se não houver um número único, a aba fica sem herói.
- **O herói do Financeiro é compacto:** o tile fica do tamanho e no lugar que tem hoje, na linha de KPIs; só o fundo vira o degradê e o texto vai para `color-on-zones`. O número tem os mesmos 44 px dos outros KPIs (um valor em reais a 72 px não cabe em 3 ou 4 colunas). "Sobrou" negativo deixa de usar cor de aviso dentro do herói: o sinal de menos já está no valor.
- Os demais números de KPI passam de 34 para 44 px.
- As cores de categoria (`cat1` a `cat8`, `cat-other`) não mudam e continuam globais.

### Provas e Configurações

- Todos os tiles neutros; sem herói (o herói da prova mora no Painel).
- As duas telas ganham o cabeçalho que as outras já têm: `h1` ("Provas", "Configurações") e uma linha de apoio.

### Moldura (todas as telas)

- Selo da marca: degradê de zonas com ícone em `color-on-zones` (item 1).
- Item ativo do menu lateral: bloco `color-ink` com texto e ícone em `color-on-ink`. Barra inferior do celular: rótulo em `color-ink`, ícone em `color-accent` (como hoje).
- Brilhos da página: 30% e 32% no escuro, 18% e 20% no Gelo.
- `h1` de página: 64 px no desktop, 40 px no celular.
- Botão "Sincronizar" do topo: primário, tamanho `sm`.

### Tela de entrada

Só troca de tokens (raios, `shadow-glow`, botão `lg`). Cena do pulso, textos e fluxo não mudam.

## Tokens e componentes (`packages/ui`)

- **`tokens.css`** passa a ter os valores de `project/tokens.json` do artifact: os 25 itens da lista, os tokens novos (`color-ink-hover`, `color-on-ink`, `color-accent-tint`, `color-on-accent`, `color-focus`, `color-zone-amber`, `color-on-zones`, `color-warn-ink`, `color-calm-ink`, os quatro `*-tint`, os quatro `color-sleep-*`, `color-battery-from/to`, `shadow-overlay`, `shadow-glow`, `radius-dot/chip/pill`) e os nomes antigos intactos (prefixo `color-`, `radius-tile`, `radius-control`).
- **Um lugar só para o degradê de zonas:** `--gradient-zones` feito dos tokens; `ZONE_STOPS` e os degradês escritos à mão em `charts.tsx`, `RaceRing.tsx`, `ScoreCard.tsx` e `PulseScene.tsx` passam a ler dele (item 13).
- **Texto de status:** os 35 usos de `text-good`, `text-warn`, `text-bad`, `text-calm` viram `text-*-ink` (item 4). As cores de marca seguem só em pontos e barras.
- **`Tile`:** props `tone` e `hero`, como na regra acima; sem a linha de zonas.
- **`Button`:** tamanhos `sm` (40), `md` (44), `lg` (48) e forma só de ícone; hover do primário em `color-ink-hover` (itens 3 e 20).
- **`Field`:** estado `error` (item 21).
- **`Badge` (novo):** ponto + tinta + fundo tingido; substitui os selos escritos à mão em `Weather.tsx`, `KeyBanner.tsx` e no estado da Garmin (item 5).
- **`Sheet`:** `shadow-overlay`.
- Cor da barra do navegador no Gelo: `#d2d8df` (`index.html` e `lib/theme.ts`).

## Minhas decisões (confira)

- **O herói é uma faixa, não o tile inteiro,** quando o tile tem gráfico (Prova no Painel): gráfico sobre degradê não se lê.
- **Passos sem "acima/abaixo da média"** (explicado acima). Muda o texto que você viu no mockup.
- **A ordem do Painel muda:** prova e clima de hoje sobem para o topo, as métricas vêm logo depois, e filtros e análise descem. É a ordem do mockup; hoje a análise vem primeiro.
- **No Financeiro o herói é compacto** (mesmo tamanho de tile, número de 44 px), porque um valor em reais a 72 px não cabe.
- **Verde, âmbar e vermelho de "melhorou/piorou" continuam** dentro dos tiles de cor; dentro do herói tudo fica na tinta escura.
- **Provas e Configurações ganham `h1`.** Hoje não têm; é a única adição de conteúdo além de Passos.
- **"Ajustes" no lugar de "Configurações"** só na barra inferior do celular (item 12), porque seis itens em 375 px deixam 62 px para cada rótulo. O menu lateral continua "Configurações".
- **Peso em `calm`** na Composição, para a linha de quatro KPIs não ter um tile cinza no meio.
- **As lavagens de cor são calculadas** (`color-mix` a partir do tom), não seis tokens novos por tema.
- **Números:** 72 px no herói, 60 px em tile de cor, 44 px em KPI do Financeiro; no celular, 52, 44 e 34 px.
- **Body Battery no Gelo** usa `#a86000 → #b96d00`, valor provisório escolhido só pelo contraste (item 10).
- **Não mexo** nas cores de dado do Gelo. Com o Gelo mais cinza, zonas, séries e quatro categorias ficam entre 1,8 e 3,0:1 como marca; todas têm rótulo ao lado. É a próxima melhoria natural, fora deste trabalho.

## Fases

Cada fase termina com `pnpm test` e `pnpm typecheck` passando em `apps/sports` e com a tela conferida no navegador: escuro e Gelo, desktop e 375 px. Teste antes do código; dados de teste sintéticos. Commit por fase, só com autorização do dono.

0. **Base:** tokens, componentes de `packages/ui`, moldura, troca das classes de status, degradê em um lugar só. O app inteiro já muda de pele aqui (ainda sem herói e sem tiles de cor).
1. **Painel:** herói da prova, tiles de cor, Passos (API, depois tile).
2. **Composição.**
3. **Financeiro.**
4. **Provas, Configurações e tela de entrada.**
5. **Fecho:** uma revisão independente do branch inteiro; atualizar o guia do artifact para descrever a variante B como a regra oficial (hoje o guia ainda diz "a cor é dado").

## Fica para quem constrói

- A grade exata dos cinco tiles de métrica do Painel e os ajustes finos de espaçamento.
- O herói das abas Conta e Panorama (ou a decisão de não ter).
- Como `tone` e `hero` viram classes no Tailwind 4, desde que os valores venham dos tokens.
- Se a leitura de hoje em `daily_metrics` não existir até a primeira sincronização do dia, mostrar o estado "sem leitura".
- Ordem dos passos dentro de cada fase.

## Pronto quando

- As cinco telas e a de entrada batem com a regra de cor acima; o Painel bate com o cartão PainelOusado (menos a frase de Passos).
- Todo o conteúdo de hoje continua presente em cada tela.
- Passos aparece no Painel com dados reais da Garmin e some para travessão quando não há leitura.
- No Financeiro não há cor de fundo em tile, e as categorias têm as mesmas cores de antes.
- Nenhum texto fica abaixo de 4,5:1 nos dois temas (o teste de tokens cobre os pares da lista; tiles de cor e herói conferidos no navegador).
- 375 px sem rolagem horizontal; `prefers-reduced-motion` respeitado; PWA instala.
- Testes e typecheck passam.
