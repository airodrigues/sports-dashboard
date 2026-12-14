# Aparência por dispositivo · 13/12/2026
Implementação fab6c22 da branch codex/layouts-gazeta integrada a main por fast-forward e enviada ao GitHub. Aprovada a segunda rodada de três propostas e a manutenção do visual anterior. Escopo e decisões em [Aparência](APARENCIA.md). Nenhuma mudança de API, banco, autenticação ou sincronização.

## Verificado
- Em apps/sports, pnpm typecheck e pnpm test passaram. Build e 460 testes em 36 arquivos. Testes novos em tests/web/layout.test.tsx. A gravura consta em dist/client/sw.js.
- Chrome local com o frontend compilado e respostas sintéticas. Cinco áreas, quatro layouts, dois temas, larguras de 375 e 1440 px. Verificadas seleção, persistência após recarga, exceção no Financeiro, restauração, mostrador e índice. Sem prova ativa, conferidas larguras de 375, 1024 e 1440 px. O desenho da Pista sangra intencionalmente até a borda do cartaz, sem rolagem horizontal da página.
- Os protótipos e o acervo pessoal são entregas externas ao Git. A implementação do app independe desses arquivos.

## Produção
Publicado em https://sports.toolcraftweb.com com o build testado de fab6c22. Versão Cloudflare ffbd70f7-b476-4420-bd07-916790a26e54. O D1 não tinha migrações pendentes. Wrangler preservou as variáveis e os segredos existentes.
A página inicial e /api/health responderam 200. /api/overview sem sessão respondeu 401. Os hashes de JS e CSS principais, gravura e sw.js coincidiram com os arquivos locais.

## Próximo passo
Avaliar em dispositivo físico com a sessão habitual. Não foram validados em produção os fluxos autenticados, o uso offline após atualização, as integrações externas e a acessibilidade completa.
