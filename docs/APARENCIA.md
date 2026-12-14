# Aparência do Sports
Em Configurações → Aparência, a escolha geral vale para as cinco telas. Em Layout por área, cada seção pode seguir o padrão ou ter uma exceção fixa. Usar o padrão em todas as áreas remove as exceções. A seleção vale no navegador, sem sincronização entre aparelhos.

- Gazeta é o padrão para quem não escolheu um visual. A gravura de src/web/gazeta.webp aparece com ou sem prova e integra o cache de recursos da PWA.
- Órbita permite selecionar um indicador. Passos são relativos ao maior valor dos sete dias exibidos. A preparação segue o anel atual de 16 semanas.
- Pista tem destaque e índice navegável dos títulos da tela. No Financeiro, Pista e Órbita mostram proporções sobre a soma dos valores positivos das categorias da aba. Os totais originais continuam nos cartões.
- Zonas 2 preserva o visual anterior, inclusive a ficha da prova com o gráfico integrado.
- Chronograph traz um console tátil de instrumentos físicos (ECG ao vivo, LEDs de Body Battery, mostrador analógico de carga, cronógrafo e mixer de categorias no Financeiro).
- Monolith aplica uma matriz arquitetônica suíça sem cantos arredondados, com coluna-mestre esquerda no desktop, inspetor inline e matriz Waffle de 100 pontos no Financeiro.

## Implementação em apps/sports
src/web/lib/layout.ts lê sports-layouts do localStorage, valida os nomes e aplica a preferência da rota sobre a geral. Se o armazenamento estiver bloqueado, a escolha dura até recarregar. A chave existente sports-theme mantém o claro ou escuro independente. A entrada continua com a cena original.
AppShell fornece o contexto e atualiza data-layout no HTML após autenticação. LayoutChoice implementa os controles. Focus.tsx recebe os mesmos dados dos componentes existentes. layouts/shared.css reúne os ajustes comuns aos três visuais novos e layouts/choice.css estiliza a seleção. Os demais CSS mapeiam os nomes dos visuais. Não incluir código ou dados das demonstrações no app.
