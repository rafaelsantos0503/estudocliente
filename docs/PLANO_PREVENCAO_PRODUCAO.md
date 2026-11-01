# Plano de Prevencao de Producao - Frontend

Data de criacao: 2026-02-27
Escopo: `estudocliente`

## 1. Gate obrigatorio antes de merge/push
1. `npm run build`
2. `npm run typecheck` (rodar apos build para garantir `.next/types`)
3. `npm run test -- --runInBand --watch=false`
4. Validar smoke manual:
- Fluxo de questoes abre normalmente.
- Botao `Relatar bug da questao` abre popover em 2 passos.
- Envio do chamado mostra sucesso.
- Menu super admin mostra `Analise de bugs`.
- Tela `Analise de bugs` lista chamados e abre CRM.

## 2. Politica de deploy seguro
1. Sempre deploy em janela monitorada (evitar deploy sem acompanhamento).
2. Deploy em etapas:
- etapa A: publicar frontend;
- etapa B: validar health/smoke em producao;
- etapa C: liberar comunicacao para time.
3. Se qualquer smoke falhar, rollback imediato para ultimo build estavel.

## 3. Observabilidade minima apos deploy (15-30 min)
1. Monitorar erros 5xx no backend consumido pelo frontend.
2. Monitorar console/client logs para falhas de fetch em `/support/*` e `/admin/crm/*`.
3. Validar metricas de uso da tela de questoes (queda abrupta = sinal de regressao).

## 4. Rollback operacional
1. Condicoes de rollback imediato:
- erro em fluxo principal de questoes;
- chamado de bug nao envia;
- super admin sem acesso a analise.
2. Procedimento:
- reverter para o commit anterior estavel;
- redeploy;
- repetir smoke completo.

## 5. Checklist rapido de liberacao
- [ ] Build ok
- [ ] Typecheck ok
- [ ] Testes ok
- [ ] Smoke manual ok
- [ ] Observabilidade acompanhada apos deploy
- [ ] Plano de rollback pronto
