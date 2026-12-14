# Aparência por dispositivo · 13/12/2026
Implementação local na branch codex/layouts-gazeta sobre 4e6be75. Aprovada a segunda rodada de três propostas e a manutenção do visual anterior. Escopo e decisões em [Aparência](APARENCIA.md). Nenhuma mudança de API, banco, autenticação ou sincronização. Sem commit, push, mesclagem ou publicação.

## Verificado
- Em apps/sports, pnpm typecheck e pnpm test passaram. Build e 460 testes em 36 arquivos. Testes novos em tests/web/layout.test.tsx. A gravura consta em dist/client/sw.js.
- Chrome local com o frontend compilado e respostas sintéticas. Cinco áreas, quatro layouts, dois temas, larguras de 375 e 1440 px. Verificadas seleção, persistência após recarga, exceção no Financeiro, restauração, mostrador e índice. Sem prova ativa, conferidas larguras de 375, 1024 e 1440 px. O desenho da Pista sangra intencionalmente até a borda do cartaz, sem rolagem horizontal da página.
- Os protótipos e o acervo pessoal são entregas externas ao Git. A implementação do app independe desses arquivos.

## Próximo passo
Avaliar em dispositivo físico com a sessão habitual antes de publicar. Não foram verificados em ambiente real o funcionamento offline após atualização, as integrações externas e a acessibilidade completa. Aguardar instrução do proprietário para mesclar ou publicar.
