# Refactor Log - Cronograma

## Objetivo geral
- Reduzir redundancia, melhorar componentizacao, organizacao, legibilidade e performance da feature de cronograma.
- Preservar 100% das regras de negocio e contratos existentes (API, tipos e comportamento de UI).
- Executar mudancas incrementais, com validacao completa em cada etapa.

## Regras de seguranca
- Nao alterar nomes/chaves de payloads da API.
- Nao alterar contratos de tipos consumidos por outros componentes.
- Nao alterar fluxos de negocio implicitos (fallbacks, preferencias, ordem de resolucao).
- Nao remover fallback sem validacao explicita.
- Nao unificar logicas semelhantes quando houver risco de diferenca funcional.
- Trabalhar em mudancas pequenas e isoladas por etapa.
- Parar imediatamente se a validacao da etapa nao for conclusiva.

## Mapa dos arquivos envolvidos
- Pagina principal e orquestracao:
  - `app/(menuWide)/cronograma/page.tsx` (7113 linhas; estado, efeitos, fetch, calculos, handlers e renderizacao)
- Componentes da feature:
  - `app/(menuWide)/cronograma/components/ConfigModal.tsx`
  - `app/(menuWide)/cronograma/components/StudyPlanModal.tsx`
  - `app/(menuWide)/cronograma/components/DayPlansModal.tsx`
  - `app/(menuWide)/cronograma/components/RecordModal.tsx`
  - `app/(menuWide)/cronograma/components/ContestSwitchModal.tsx`
  - `app/(menuWide)/cronograma/components/PlanPickerModal.tsx`
  - `app/(menuWide)/cronograma/components/*` (demais modais e blocos auxiliares)
- Utilitarios e regras puras:
  - `app/(menuWide)/cronograma/utils/cronograma-contest.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-study-plan.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-records.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-misc.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-dates.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-formatters.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-errors.ts`
  - `app/(menuWide)/cronograma/utils/cronograma-colors.ts`
- Contratos e tipos:
  - `app/(menuWide)/cronograma/types/api.ts`
  - `app/(menuWide)/cronograma/types/domain.ts`
  - `app/(menuWide)/cronograma/types/ui.ts`
  - `app/(menuWide)/cronograma/schemas/cronograma-schemas.ts`
  - `app/(menuWide)/cronograma/cronograma-constants.ts`
- Cliente de API (referencia de contrato):
  - `app/api/cronograma/client.ts`

## Checklist de etapas
- [x] Etapa 1 - Extrair selector puro de nomes candidatos de concurso (duplicacao literal no `page.tsx`).
- [ ] Etapa 2 - Extrair comparacao pura de `ContestCardMeta` para reduzir duplicacao de comparacao campo a campo.
- [ ] Etapa 3 - Extrair funcao pura de merge de `ContestCardMeta` preservando prioridade atual dos campos.
- [ ] Etapa 4 - Extrair calculos puros de agregacao semanal de registros (minutos/questoes/barras).
- [ ] Etapa 5 - Extrair hook de responsabilidade unica para transicao de etapa do Config Wizard (sem alterar fluxo).

## Etapa atual
### Analise inicial (concluida)
- Responsabilidades misturadas encontradas em `page.tsx`:
  - Estado: ~71 `useState` no mesmo componente.
  - Efeitos: ~62 `useEffect` com responsabilidades heterogeneas (fetch, sincronizacao de storage, scroll lock, bootstrap).
  - Fetch de dados: carregamento de cronograma, planos, registros, careers/contests/subjects e metadados de concurso no mesmo arquivo.
  - Calculos derivados: ~138 `useMemo` incluindo regras de selecao, filtros, agregacoes e labels.
  - Modais: controle e props de multiplos modais centralizados na pagina.
  - Wizard: estado + navegacao + busca + persistencia de estrategia no mesmo escopo.
  - Records: criacao/edicao/exclusao + contexto + validacao e conflitos de horario no mesmo componente.
  - Helpers/selectors: ha logica pura relevante dentro da pagina que pode ser extraida com seguranca.
- Principais problemas de arquitetura observados (sem alteracao):
  - Alto acoplamento entre UI, estado e efeitos assincronos.
  - Duplicacao literal de blocos de calculo (ex.: nomes candidatos de concurso).
  - Duplicacao de comparacao campo a campo de `ContestCardMeta`.
  - Dificil rastreabilidade de regras de prioridade/fallback por estarem dispersas.
  - Superficie grande para regressao caso mudancas sejam feitas em lotes grandes.

### Etapa 1 (pre-implementacao)
- Nome da etapa: Extrair selector puro de nomes candidatos de concurso.
- Objetivo: remover duplicacao literal de construcao da lista de nomes candidatos, sem alterar prioridade, fallback ou deduplicacao.
- Arquivos planejados:
  - `app/(menuWide)/cronograma/utils/cronograma-contest.ts`
  - `app/(menuWide)/cronograma/page.tsx`
- Por que a etapa e segura:
  - Refatoracao puramente mecanica de logica identica ja existente duas vezes.
  - Sem alteracao de contrato externo, payload, endpoint ou estrutura de estado.
  - Mantem mesma ordenacao e mesma regra de deduplicacao por indice.
- Comportamentos que devem permanecer identicos:
  - Prioridade dos candidatos: `selectedContestName` > `activeStudyPlan.contest_name` > `plan.contest_name` > `activeStudyPlan.name` > nome do plano selecionado > primeiro nome de item.
  - Trim de valores e remocao de vazios.
  - Remocao de duplicados preservando primeira ocorrencia.
  - Dependencias de memo/reatividade equivalentes.

### Etapa 1 (pos-implementacao) - concluida
- O que foi feito:
  - Extraida funcao pura `buildContestCandidateNames` em `cronograma-contest.ts`.
  - Substituidos os dois blocos duplicados no `page.tsx` para usar o selector extraido.
- Arquivos alterados:
  - `app/(menuWide)/cronograma/utils/cronograma-contest.ts`
  - `app/(menuWide)/cronograma/page.tsx`
  - `temp/cronograma-refactor-log.md`
- Resultado funcional esperado:
  - Mesma lista final de candidatos, com mesma prioridade, deduplicacao e filtragem de vazios.
  - Sem mudanca de comportamento de UI ou regra de negocio.

## Mudancas concluidas
- Criado selector puro reutilizavel para nomes candidatos de concurso:
  - `buildContestCandidateNames(...values)` com:
    - trim em cada valor
    - filtro de vazios
    - deduplicacao preservando primeira ocorrencia
- Reuso aplicado em dois pontos do `page.tsx`:
  - `contestCardLookupNames`
  - `contestCardCandidateNames`

## Validacoes executadas
- Mapeamento e leitura da feature antes de alterar codigo.
- Typecheck:
  - `npm run typecheck` -> OK
- Lint (script do projeto):
  - `npm run lint` -> FALHOU (script `next lint` invalido no contexto atual; mensagem: "Invalid project directory ...\\lint")
- Lint (fallback direto):
  - `npx eslint app/(menuWide)/cronograma/page.tsx app/(menuWide)/cronograma/utils/cronograma-contest.ts` -> FALHOU (ausencia de `eslint.config.*` com ESLint v9)
- Build:
  - `npm run build` -> OK
- Conferencias adicionais:
  - Imports: sem erro de compilacao.
  - Tipos: sem erro de compilacao.
  - Sem duplicacao nova introduzida na area alterada.

## Riscos encontrados
- Arquivo central (`page.tsx`) muito grande, com multiplas regras entrelacadas.
- Pipeline de lint inconsistente no repo atual (bloqueia validacao automatica de lint nesta rodada).
- Worktree com diversas mudancas pre-existentes nao relacionadas; necessario manter isolamento estrito por arquivo.

## Pendencias
- Normalizar estrategia de lint do projeto (fora desta etapa de refactor funcional) para cumprir 100% das validacoes automaticas.
- Executar Etapa 2 somente apos seu ok.

## Proximo passo recomendado
- Etapa 2: extrair comparacao pura de `ContestCardMeta` (somente funcao helper + troca mecanica dos blocos de comparacao), mantendo prioridade e merge atuais inalterados.
