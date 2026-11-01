# Tela Questoes (pack)

Fonte:
- HTML: `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\questoes.html`
- CSS: `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\questoes.css`
- JS: `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\questoes.js`

Estrutura principal (classes-chave):
- `header` com `status-bar` e `main-nav`
- `section.content-filters` (filtros)
- `section.session-progress` (progresso da sessao)
- `main.container.main-content`
  - `div.question-container` (conteudo da questao)
  - `aside.sidebar` (menu lateral)
- `section.sidebar-panel` (tabs do sidebar)
  - `data-panel="subjects" | "tips" | "achievements" | "review" | "cronograma" | "ranking" | "pomodoro"`
- `footer`

Pontos de atencao:
- Sidebar precisa colapsar no mobile.
- Verificar scroll interno e alturas fixas no container da questao.
- Checar componentes de filtro para nao quebrar em 320px.

