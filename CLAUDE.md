# Sports dashboard

Monorepo pnpm: `apps/sports` (Cloudflare Worker + D1, Hono, Drizzle, React + TanStack) e `packages/ui` (tokens CSS).
Specs de cada área em `docs/superpowers/specs/` (o formato do CSV financeiro está em `2026-11-18-financeiro-design.md`).
Fale com o dono em português.

## Como trabalhar

- Teste antes do código: escreva o teste, veja falhar, implemente, veja passar. Dados de teste são sempre sintéticos.
- Antes de cada commit, rode em `apps/sports`: `pnpm test` (suíte inteira) e `pnpm typecheck`. Os dois precisam passar.
- Mudança visível na tela: confira no navegador (servidor de preview) antes de dizer que terminou.
- Funcionalidade grande ou nova: converse primeiro, escreva um resumo curto e só comece a codar depois que o dono aprovar.
  Ajuste pequeno: faça direto e diga o que fez.

## Git

- Trabalho novo vai num branch; mescla no `main` (fast-forward) só quando o dono pedir ("Mesclar no main").
- Commit e push só quando pedido. O remoto é `origin` (GitHub, repositório privado `sports-dashboard`).

## Privacidade (inegociável)

- Nunca commite dados reais do dono: valores, nomes, conta, limite, CPF, endereço, medições Fitdays, e-mail.
  Os CSVs reais ficam fora do repo, em `Z:\OneDrive\etc\EXTRATO`.
- A chave Garmin e o `.dev.vars` nunca são exibidos, logados nem commitados; mostre só nomes e tamanhos.
- Dados de saúde e finanças ficam atrás do login (o middleware de sessão falha fechado; rotas novas vêm depois dele).

## Detalhes que já deram problema

- Arquivos sempre com fim de linha LF. Em scripts Python use `newline=''`; não use heredoc do bash para texto com `\`.
- D1: um batch é uma transação; no máximo 100 parâmetros por statement.
- Cores de categoria são globais (`cat1`..`cat8` em `packages/ui/src/styles/tokens.css`); elementos que não são categoria usam tons neutros.

## Financeiro: conversão mensal

- Um único CSV por mês (cartão Itaú + Mercado Pago + conta), no formato "financeiro v1" da spec.
- Confira os totais de cada fatura e os saldos da conta contra o banco antes de entregar.
- Transferência entre contas próprias, aplicação, resgate e pagamento de fatura são `movimentacao`, nunca receita ou gasto.
