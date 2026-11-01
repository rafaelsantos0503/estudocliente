# Scanner / Raio-X (Redesign pt-BR)

## Escopo
- Manter regra de negócio e contratos atuais.
- Não adicionar funcionalidades novas.
- Reorganizar hierarquia visual para leitura analítica.
- Mobile-first com desktop dedicado.

## Wireframes Low-Fi

### Desktop (rail + análise)
```text
+--------------------------------------------------------------------------------------+
| RAIL ESQUERDO (compacto) | CONTEÚDO ANALÍTICO                                       |
|--------------------------|-----------------------------------------------------------|
| Scanner / Raio-X         | HERO DO CONCURSO                                         |
| Busca                    | - Concurso selecionado                                   |
| Lista de concursos       | - Confiança do vínculo histórico                         |
| (item selecionado)       | - Metadados (carreira, banca, ano, atualização)          |
| Limpar seleção           |-----------------------------------------------------------|
| Nota de integração       | KPI STRIP (4 cards, 1 linha)                             |
|                          | [Questões] [Edições] [Série] [Confiança]                 |
|                          |-----------------------------------------------------------|
|                          | COLUNA PRINCIPAL              | COLUNA LATERAL            |
|                          | Matérias recorrentes          | Timeline de edições       |
|                          | - Recorrência                 | - Ano + concurso          |
|                          | - Cobertura média             | - Confiança              |
|                          | - Tendência                   | - Top matérias           |
+--------------------------------------------------------------------------------------+
```

### Mobile (ordem-first)
```text
+--------------------------------------+
| Seletor de concurso (rail vira bloco)|
| Busca + lista                         |
+--------------------------------------+
| Hero do concurso selecionado          |
| Confiança + metadados                 |
+--------------------------------------+
| KPIs 2x2                              |
| [Questões] [Edições]                  |
| [Série]    [Confiança]                |
+--------------------------------------+
| Matérias recorrentes                  |
| Linhas por matéria + barras           |
+--------------------------------------+
| Edições relacionadas (timeline)       |
| Item por ano/concurso                 |
+--------------------------------------+
```

## Wireframes Mid-Fi

### Desktop
```text
┌─────────────── RAIL (320) ───────────────┐ ┌────────────── MAIN (fluida) ──────────────┐
│ [Label scanner]                           │ │ Concurso selecionado                        │
│ [Título concursos relacionados]           │ │ PC SP · Investigador                         │
│ [Input buscar]                            │ │ Polícia Civil de São Paulo                   │
│ ┌ Item concurso (selected) ┐              │ │ [Polícia Judiciária] [VUNESP] [Ref 2025]    │
│ │ ano / título / subtítulo  │              │ │ [Confiança alta] 94% vínculo histórico       │
│ │ tags carreira+banca       │              │ ├──────────────── KPI Strip ────────────────┤
│ └───────────────────────────┘              │ │ Questões | Edições | Série | Confiança      │
│ ...                                       │ ├─────────────────────────────────────────────┤
│ [Limpar seleção]                          │ │ Matérias recorrentes | Edições relacionadas  │
│ [Nota integração]                         │ │ (coluna principal)   | (timeline lateral)   │
└───────────────────────────────────────────┘ └─────────────────────────────────────────────┘
```

### Mobile
```text
┌──────────────────────────────────────────┐
│ Concursos relacionados                    │
│ [Buscar concurso]                         │
│ [Item selecionado]                        │
└──────────────────────────────────────────┘
┌──────────────────────────────────────────┐
│ Concurso selecionado + confiança          │
│ Chips (carreira/banca/referência)         │
└──────────────────────────────────────────┘
┌──────────────────────────────────────────┐
│ KPI 2x2                                   │
└──────────────────────────────────────────┘
┌──────────────────────────────────────────┐
│ Matérias recorrentes (lista vertical)     │
└──────────────────────────────────────────┘
┌──────────────────────────────────────────┐
│ Edições relacionadas (timeline)           │
└──────────────────────────────────────────┘
```

## Component Map (Implementado)
- `ScannerPageContent`
  - Grid root mobile-first (`xl`: rail + conteúdo)
  - `ScannerContestPicker` (rail compacto)
  - Estado principal:
    - `ScannerAnalysisSkeleton`
    - `ScannerEmptyState`
    - `ScannerErrorState`
    - `ScannerLoadedState`
- `ScannerLoadedState`
  - Hero do concurso selecionado
  - KPI strip (4 cards)
  - `ScannerRecurringSubjects` (coluna principal)
  - Lista timeline:
    - `ScannerEditionCard` (item com marcador temporal)

## Estados de UI
- `hover`
  - Itens de concurso: fundo `surface-2`, borda mais evidente.
  - Cards timeline: sem elevação pesada, apenas contraste de superfície.
- `focus`
  - Ring azul sutil (`focus-visible:ring-brand-blue/35`) em itens interativos.
- `selected`
  - Concurso selecionado usa borda/acento por `accentColor` da fixture.
- `loading`
  - Skeleton coerente com hero + KPI strip + lista de matérias + timeline.
- `empty`
  - Bloco de orientação com 3 passos, sem alterar fluxo.
- `error`
  - Cartão de falha com ação de retry e contexto do concurso selecionado.

## Escala Visual (Tokens)
- Tipografia (classes semânticas):
  - Hero: `text-h2`
  - Seções: `text-h4`
  - Subtítulos e corpo: `text-body`, `text-body-sm`
  - Microlabels: `text-caption`, `text-ui`
- Spacing:
  - Blocos principais: `p-5` / `sm:p-6`
  - Gaps estruturais: `gap-5`
  - Gaps internos de leitura: `space-y-3`, `space-y-4`, `space-y-5`
- Radius:
  - Superfícies: `rounded-lg` (cards principais)
  - Elementos internos: `rounded-md`
  - Badges/chips: `rounded-full`
- Cores:
  - Fundo/superfície: `--ds-surface`, `--ds-surface-2`
  - Texto: `--ds-text`, `--ds-muted`
  - Bordas: `--ds-border`
  - Destaque analítico: `brand-blue` em doses pequenas
- Sombras:
  - Preferência `shadow-none` ou sombra mínima herdada; sem sombras pesadas.

## Sugestões de SVGs Simples

### Barra analítica (recorrência/cobertura)
```svg
<svg width="220" height="10" viewBox="0 0 220 10" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="220" height="10" rx="5" fill="#E7EAF0"/>
  <rect width="142" height="10" rx="5" fill="#4F6BFF"/>
</svg>
```

### Badge de confiança
```svg
<svg width="118" height="28" viewBox="0 0 118 28" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="0.5" y="0.5" width="117" height="27" rx="14" fill="#EEF2FF" stroke="#C7D2FE"/>
  <circle cx="16" cy="14" r="4" fill="#4F6BFF"/>
  <text x="28" y="18" font-size="12" fill="#1A1A1A" font-family="system-ui">Confiança alta</text>
</svg>
```

### Timeline de edições
```svg
<svg width="20" height="120" viewBox="0 0 20 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <line x1="10" y1="20" x2="10" y2="120" stroke="#D7DEE8" />
  <circle cx="10" cy="14" r="5" fill="#4F6BFF"/>
</svg>
```
