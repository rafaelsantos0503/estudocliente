# Guia de integracao das telas do pack

Objetivo: integrar o HTML/CSS das telas do pack em rotas protegidas, mantendo responsividade mobile-first.

## Fonte das telas (pack)
Pasta base: `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix`

Arquivos por tela:
- Inicio: `index.html`, `index.css`, `index.js`
- Questoes: `questoes.html`, `questoes.css`, `questoes.js`
- Simulados: `simulados.html`, `simulados.css`, `simulados.js`
- Estatisticas: `progresso.html`, `progresso.css`, `progresso.js`
- Concursos: `concursos.html`, `concursos.css`, `concursos.js`

## Mapa de menus atuais
Arquivos do nav atual:
- `components/landing/header/MainNav.tsx` (links e labels)
- `components/landing/header/Header.tsx` (header da landing)

Menus (labels atuais):
- Inicio
- Questoes
- Simulados
- Estatisticas
- Concursos

## Regras de rotas protegidas (definicao)
Comportamento esperado:
- Se o usuario nao estiver logado e clicar em qualquer menu protegido, abrir o menu de login.
- Se estiver logado, navegar normalmente.

## Etapas sugeridas
1) Criar camada de protecao de rotas e gatilho do login (sem alterar HTML/CSS ainda).
2) Separar o HTML do pack em componentes por tela, mantendo a mesma estrutura.
3) Migrar CSS por tela para arquivos locais do app, revisando nomes de classes e variaveis.
4) Validar responsividade (mobile-first) em cada tela antes de seguir para a proxima.
5) Ajustar navegacao, estados e interacoes do JS do pack para hooks/estado do app.

## Checklist responsivo (por tela)
- Layout em 320px sem overflow horizontal.
- Conteudos principais em coluna no mobile.
- Sidebar/menus colapsados quando necessario.
- Tipografia legivel em 320px (12-16px minimo).
- Imagens e cards com largura fluida.

