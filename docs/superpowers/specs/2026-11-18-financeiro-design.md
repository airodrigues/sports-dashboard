# Financeiro: painel do cartão e investimentos

## Por quê

O dono quer acompanhar, todo mês, para onde vai o dinheiro do cartão de crédito, com foco profundo nos gastos por segmento, e ver o saldo dos investimentos. Hoje só existem os prints das faturas. Todo mês ele manda os prints, Claude converte para um CSV no formato abaixo, e ele importa pela tela.

O dono aprovou o pedido como descrito ("não errou nem uma vírgula") e deixou o resto por conta de Claude ("pode começar"). Tudo abaixo que não foi dito por ele é decisão de Claude.

## Objetivos

- Item "Financeiro" no menu lateral (e na barra do celular), atrás do mesmo login.
- Importar o CSV mensal com prévia antes de gravar. Reimportar a mesma fatura substitui a anterior, permitindo corrigir uma categoria. Uma fatura pode ser excluída pela tela.
- Painel bonito e analítico, no mesmo visual "Zonas" do resto do app:
  - **Resumo do mês:** total da fatura (comparado à anterior e à média), compras novas × parcelas de compras antigas, compromisso futuro em parcelas e saldo dos investimentos.
  - **Evolução mensal:** total por fatura, empilhado por categoria.
  - **Foco no cartão:**
    - ranking de categorias do mês, com participação e diferença para a média dos 6 meses anteriores;
    - toque numa categoria para ver as compras;
    - mais usados (estabelecimentos);
    - gastos fixos (assinaturas e contas que se repetem com valor estável).
  - **Parcelamentos:** parcelas ativas, quando cada uma termina, e a projeção do compromisso nos próximos 12 meses.
  - **Limite:** uso do limite ao longo do tempo. Internacional: total em US$ e IOF.
  - **Investimentos:** saldo e rendimento informados.
  - **Lançamentos:** tabela com busca e filtro de categoria.

## Fora do escopo

- Extrato da conta corrente, receitas e orçamento.
- Edição de lançamentos na tela (uma correção é feita no CSV e reimportada).
- Mais de um cartão.
- Leitura automática dos prints pelo app.

## Anti-objetivos

- Dados reais no git. O CSV real fica fora do repositório; os testes usam dados sintéticos.
- Expor CPF, endereço ou número do cartão: o CSV não os carrega.
- Uma importação parcial que deixe uma fatura pela metade.

## Abordagens consideradas

1. **Mesma base do app (Worker + D1 + página React), análise no navegador.** São poucas centenas de linhas por ano. O servidor só guarda e devolve; as funções de análise ficam em `src/shared/finance` e são testáveis. **Escolhida.**
2. **Análise no servidor (uma rota por gráfico).** Dá mais trabalho, gasta mais CPU do plano gratuito e não ganha nada nesse volume.
3. **App separado.** Exigiria outro login e outro deploy; o dono pediu um item no menu deste.

## Formato do CSV ("financeiro v1")

- UTF-8 com BOM, separador `;`, decimal com ponto e datas ISO (`AAAA-MM-DD`).
- Uma linha por registro; a coluna `tipo` diz o que é.
- Colunas: `tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio`.

| tipo | O que é | Colunas usadas |
|---|---|---|
| `fatura` | Cabeçalho da fatura | `fatura` (AAAA-MM do vencimento), `data` (vencimento), `descricao` (cartão), `valor` (total da fatura) |
| `resumo` | Um número do resumo da fatura | `fatura`, `descricao` = `fechamento` (usa `data`) ou `fatura_anterior`, `saldo_financiado`, `limite_total`, `limite_disponivel`, `parcelas_proxima_fatura`, `parcelas_demais_faturas` (usam `valor`) |
| `pagamento` | Pagamento da fatura anterior | `fatura`, `data`, `valor` |
| `lancamento` | Compra, parcela ou estorno (valor negativo) | `fatura`, `data` (data da compra original), `descricao` (texto do banco), `estabelecimento` (nome limpo), `segmento` (do banco), `categoria` (da lista abaixo), `parcela` (`n/m`, vazio se à vista), `valor` (R$), `valor_usd` (só internacional) |
| `iof` | Repasse de IOF | `fatura`, `data`, `valor` |
| `investimento` | Saldo de uma aplicação | `data`, `descricao` (conta), `valor` |
| `rendimento` | Rendimento de um período | `inicio`, `data` (fim), `descricao` (conta), `valor` |

**Categorias** (decisão de Claude, ajustáveis no CSV): Mercado, Restaurantes, Saúde, Transporte, Esporte, Educação, Vestuário, Compras online, Eletrônicos, Casa, Contas, Assinaturas, Lazer, Viagem, Serviços, Outros e Taxas (IOF).

**Conferência:** a soma de `lancamento` + `iof` de uma fatura, mais `saldo_financiado`, deve ser igual ao `valor` da linha `fatura`. A prévia mostra ✓ ou a diferença.

Exemplo sintético:

```
tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio
fatura;2026-01;2026-01-10;Cartão Exemplo;;;;;150.00;;
resumo;2026-01;2026-01-03;fechamento;;;;;;;
resumo;2026-01;;saldo_financiado;;;;;0.00;;
lancamento;2026-01;2025-12-20;PADARIA X;Padaria X;supermercado;Mercado;;40.00;;
lancamento;2026-01;2025-10-05;LOJA Y 03/10;Loja Y;vestuário;Vestuário;03/10;100.00;;
lancamento;2026-01;2025-12-28;SERVICO Z;Serviço Z;internacional;Assinaturas;;9.70;1.80;
iof;2026-01;2026-01-03;Repasse de IOF;;;Taxas;;0.30;;
investimento;;2026-01-05;Fundo Exemplo;;;;;1000.00;;
rendimento;;2026-01-05;Fundo Exemplo;;;;;12.00;;2025-12-05
```

## Dados

Migração `0005`, com três tabelas:
- `finance_statements`: cartão, `ref`, vencimento, fechamento, total, fatura anterior, saldo financiado, limites e parcelas futuras. Única por `ref` (um cartão; migração 0006).
- `finance_entries`: `statement_id` (apaga em cascata), tipo (`purchase` / `iof` / `payment`), data, descrição, estabelecimento, segmento, categoria, parcela n/m, valor e valor em US$.
- `finance_balances`: tipo (`balance` / `yield`), conta, data, início e valor. Única por (tipo, conta, data).

**Rotas:**
- `GET /api/finance`: tudo, para análise no navegador.
- `POST /api/finance/statements`: uma fatura por chamada; cabeçalho e lançamentos são substituídos num único batch (transação), então nunca fica meia fatura.
- `DELETE /api/finance/statements/:ref`: exclui a fatura e os lançamentos.
- `POST /api/finance/balances`: upsert, até 40 por chamada.

**Limites**, iguais no leitor do CSV e na API, para que a importação nunca pare no meio por um 400: 250 lançamentos por fatura, descrição de até 200 caracteres, estabelecimento de até 120 e conta de até 120. O leitor também recusa um valor ambíguo como `1.508` e um texto decodificado com a codificação errada.

O navegador envia uma fatura por vez, para ficar longe do limite de consultas do D1 por chamada no plano gratuito.

## O que fica para quem constrói

Layout dos blocos, cores das categorias (validadas com o script de paleta, no máximo 7 cores e o resto em "Outras"), textos curtos e animações dentro do padrão do app.

## Fase 2: conta corrente, receitas e limite real

Pedido do dono: incluir a conta corrente (gastos por segmento, como no cartão), uma seção de receitas (salário líquido) e o limite real com ajuste manual.

**Decisões do dono:**
- O salário inclui créditos vindos de outra conta dele.
- Uma transferência sem origem lembrada conta como receita pontual.
- Um PIX mensal fixo tem categoria própria.
- PIX pequenos de ida e volta são rateios: ficam em "Outros", e os recebidos abatem os enviados.
- Os cartões são vistos como um só "Cartão de crédito", com limite e gastos globais:
  - as compras do segundo cartão entram na fatura do mês em que a fatura dele vence;
  - o total dessa fatura é a soma dos dois cartões, e a conferência continua valendo;
  - as parcelas futuras do segundo cartão somam-se às informadas pelo banco;
  - os pagamentos dele pela conta são movimentação, não gasto.
- Limite total: a soma dos limites dos cartões e da conta, editável na tela.

**Decisões de Claude:**
- **Natureza do movimento.** Cada linha `conta` tem uma `natureza`:
  - `receita`: salário, rescisão, receita pontual, rendimentos;
  - `gasto`: saídas por categoria, com os reembolsos negativos;
  - `movimentacao`: aplicações e resgates, pagamento da fatura já importada, transferências entre contas próprias.
  - Movimentações nunca entram em receitas nem em gastos, então nada conta duas vezes.
- **Mês.** As linhas `conta` usam a coluna `fatura` como mês do movimento (AAAA-MM). Reimportar um mês substitui todos os movimentos daquele mês.
- **Fluxo do mês M:**
  - receitas de M;
  - menos as compras da fatura com vencimento em M (compras, estornos e IOF, não o valor a pagar);
  - menos os gastos da conta em M;
  - o resultado é a sobra.
  - Usar as compras, e não o valor a pagar, evita contar duas vezes um saldo financiado ou um pagamento antecipado, que passam pela conta como movimentação.
  - Sem a fatura ou sem o extrato do mês, a sobra fica em branco ("—"), com o lado que falta indicado.
  - A aplicação líquida (aplicações − resgates) aparece ao lado. Ela conta as movimentações com categoria "Investimentos" (sem diferenciar maiúsculas, singular ou plural).
  - A Visão geral abre no último mês já terminado que tenha os dois lados.
- **Limite.** O limite total fica no banco (tabela `settings`), nunca no git. O uso do limite é calculado sobre ele.
- **Tela.** O Financeiro ganha três abas: Visão geral (receitas, gastos, sobra, taxa de poupança e fluxo mensal), Cartão (o painel atual) e Conta (gastos por categoria e lançamentos).

**CSV.** Novo tipo `conta` e coluna opcional `natureza` no fim:
`tipo;fatura;data;descricao;estabelecimento;segmento;categoria;parcela;valor;valor_usd;inicio;natureza`.
Na linha `conta`, `valor` tem sinal (+ entrada, − saída) e `segmento` é o tipo do lançamento no extrato (PIX ENVIADO, RESGATE…). Arquivos sem a coluna `natureza` continuam válidos para o cartão.

```
conta;2026-01;2026-01-20;EMPRESA X;Empresa X;PIX RECEBIDO;Salário;;5000.00;;;receita
conta;2026-01;2026-01-21;FATURA PAGA;Cartão;PAGAMENTO DE FATURA;Cartão de crédito;;-150.00;;;movimentacao
conta;2026-01;2026-01-22;FULANO;Barbeiro;PIX ENVIADO;Serviços;;-40.00;;;gasto
```

