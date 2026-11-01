# Prompts - Landing Page (estudocliente)

Objetivo: recriar a landing page do `index.html` no projeto Next.js App Router `estudocliente`,
preservando visual e conteúdo, mas com responsividade e componentização React.

Referências visuais (fonte da verdade):
- `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\index.html`
- `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\index.css`
- `C:\Users\proje\Desktop\pack_simulados_simulacao_v10_fix\questoes.css`

Ordem de execução:
1) 01-auditoria.md (mapear seções, blocos, repetição)
2) 02-componentes-filemap.md (definir componentes + props + árvore + mapa de arquivos)
3) 03-implementacao-base.md (infra: fonts, FA, css landing, componentes shared)
4) 04-implementacao-secoes.md (construir seções da página e componentes landing)
5) 05-polish-validacao.md (responsividade, a11y, checklist final)

Regras importantes:
- Reusar as classes CSS existentes (não renomear).
- Manter a estrutura HTML equivalente (semântica e hierarquia).
- CSS deve ficar em `styles/landing.css` (e tokens do `questoes.css` reaproveitados).
- Next.js App Router com `app/page.tsx` compondo as seções.
- Componentes em `components/landing/*` e `components/shared/*`.
- Responsividade: desktop 2 colunas no hero, tablet 2 colunas, mobile 1 coluna, carrossel vira scroll snap.


