# Visual "Zonas" do painel Sports — design curto

**Status:** aguardando aprovação · **Data:** 18/11/2026 · **Base:** branch `feat/sports-dashboard`

## Por quê

O dono gosta das informações e de como cada uma é mostrada, mas achou a interface escura demais,
"sem vida" e sem empolgação. Mandou referências com fundos coloridos, brilhos e gradientes
(painéis cripto em violeta, Vision UI em azul, e a versão do Codex com menu lateral) e pediu animações.
Entre três direções mostradas com os dados reais, escolheu **C · Zonas**.

## Objetivo, não-objetivos e anti-objetivos

- **Objetivo:** trocar a pele e a moldura do app para a direção Zonas, com animações, mantendo todo o conteúdo.
- **Não-objetivos:** mudar métricas, textos, cálculos, API, sincronização ou quais gráficos existem.
  Tema claro fica de fora.
- **Anti-objetivos:** perder informação que existe hoje (o protótipo omitiu algumas seções por brevidade,
  e todas continuam); animação que atrapalhe a leitura ou que rode para quem pediu menos movimento;
  quebrar o uso no celular ou a instalação como PWA.

## Abordagens consideradas

1. **A · Índigo:** violeta com brilhos roxo e rosa, e o card da prova em gradiente. Mais próxima das referências cripto e do Codex.
2. **B · Oceano:** azul profundo com cards de vidro (desfoque). Vision UI. O desfoque custa desempenho no celular.
3. **C · Zonas (escolhida):** grafite ameixa, com a cor vinda das zonas de FC. A identidade sai dos próprios treinos.

## O que foi decidido (pelo protótipo aprovado)

- **Paleta:** fundo `#18131f` com dois brilhos suaves (rosa no alto à direita, azul à esquerda);
  cards `#221c2c`, cards elevados `#2a2336`, borda `rgba(255,255,255,.08)`;
  textos `#fbf8ff` / `#c2b8cf` / `#8a7f99`; destaque `#ff6a8d`.
- **Gradiente de zonas** (azul, verde, laranja, rosa) como assinatura:
  - linha de 2 px no topo de cada card;
  - anel da prova;
  - estimativa da prova;
  - barras de volume, de azul na base a rosa no topo;
  - régua da carga.
- **Moldura:**
  - menu lateral com Painel, Composição, Provas e Configurações;
  - status da Garmin no rodapé do menu;
  - cabeçalho com título grande "Boa noite", data, filtros e botão Sincronizar.
- **Card da prova:** anel de contagem regressiva à esquerda e os números ao lado.
- **Composição sem medições:** ícone da balança, três campos fantasmas (peso, gordura, músculo) e botão "Registrar medição".
- **Animações:**
  - entrada dos cards em sequência, numa única orquestração ao carregar;
  - números contando até o valor;
  - barras crescendo e linhas se desenhando;
  - anel da prova e barras de Body Battery e sono se preenchendo;
  - ícone de clima animado;
  - coração pulsando na FC de repouso real (60/FC segundos por batida);
  - ponto "conectado" pulsando.

  Tudo desligado com `prefers-reduced-motion`.

## Minhas decisões (confira)

- **Conteúdo preservado:**
  - o card da prova mantém o gráfico de evolução da estimativa contra o alvo, abaixo dos números (o protótipo não mostrava);
  - análise (volume e consistência, pace x FC, zonas), previsão de 24 h e 7 dias, calor e desempenho e a lista completa de atividades continuam, com a nova pele.
- **Celular:** o menu lateral vira barra inferior fixa com os 4 itens, e o cabeçalho encolhe.
- **O que o anel mede:** o progresso do ciclo de preparo, ou seja, 16 semanas antes da prova (ou a partir do cadastro, se for mais recente) até a data da prova. O número central é "dias para a prova". Sem prova ativa, o card mostra o convite para cadastrar uma.
- **Animação só na primeira vez:** só na primeira carga de cada página; trocar filtro atualiza sem reanimar tudo, para não cansar.
- **Implementação:** sem biblioteca nova de animação. CSS e SVG, com um hook pequeno para a contagem de números.
  No Recharts, uso a animação nativa dele ou desligo e anímo pelo CSS, o que ficar mais leve.
- **Cores de dados:** as cores validadas das zonas e séries (tokens atuais) seguem nos gráficos de dados.
  O gradiente é decorativo e não substitui legenda nem rótulo.
- **Tema:** só os tokens de `packages/ui` mudam de valor. Componentes ganham classes novas, sem tema paralelo.

## Fica para quem constrói

Espaçamentos finos, tamanhos de fonte por breakpoint, ícones exatos e
a forma de cada animação no Recharts, desde que fiquem fiéis ao protótipo
(`docs/superpowers/specs/2026-11-18-visual-zonas-prototype.html`, opção C).

## Pronto quando

- O painel bate com o protótipo C no desktop, e no celular (375 px) não há rolagem horizontal.
- Todo o conteúdo de hoje continua presente.
- As animações respeitam a redução de movimento.
- Testes e typecheck passam, e o contraste do texto continua legível.
