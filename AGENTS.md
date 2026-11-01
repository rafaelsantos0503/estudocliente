# AGENTS.md - estudocliente

## O que e este repo
Repositorio do app web principal (frontend) do projeto.

## Quando mexer aqui
- Mudancas de interface do app principal.
- Ajustes de fluxo de usuario no frontend.
- Melhorias de validacao/client-side e experiencia de uso.

## Quando NAO mexer aqui
- Mudancas de API/back-end.
- Mudancas de checkout especializado fora deste app.
- Mudancas exclusivas de landing/marketing.

## Mapa de decisao geral
- `checkoutml-estudo`: checkout/pagamento/fluxos relacionados.
- `estudocliente`: app principal web.
- `estudo-landing`: landing/marketing.
- `estudoserver`: API/back-end.
- `Jurídico`: fora de escopo tecnico.

## Dependencias com outros repos
- Consome APIs de `estudoserver`.
- Pode integrar fluxos de pagamento de `checkoutml-estudo`.
- `TODO: preencher` contrato de versao entre frontend e backend.

## Leitura obrigatoria antes de alterar
- `..\AGENTS.md`
- `..\BOOTSTRAP.md`
- `..\HEARTBEAT.md`
- `..\IDENTITY.md`
- `..\SOUL.md`
- `..\TOOLS.md`
- `..\USER.md`
- `README.md`

## Padrao visual obrigatorio (escala modular)
- Fonte da verdade visual: `styles/tokens.css` e `tailwind.config.ts`.
- Para tipografia no app, usar classes semanticas (`text-title`, `text-h1` ... `text-h6`, `text-body`, `text-small`, `text-label`, `text-ui`, `text-micro`, `text-tiny`).
- Evitar valores arbitrarios de tipografia (`text-[...]`, `leading-[...]`, `tracking-[...]`) quando existir token/classe semantica equivalente.
- Para espacamento e tamanho, preferir escala consistente (Tailwind ou tokens), evitando `p-[...]`, `m-[...]`, `gap-[...]`, `w-[...]`, `h-[...]` sem necessidade real.
- Se faltar um passo de escala, primeiro criar token em `styles/tokens.css` e expor no `tailwind.config.ts`; depois usar no componente.
- Titulos principais de pagina devem usar `text-title` (nao repetir combinacoes ad-hoc de `30px` + `leading` + `tracking`).

## Comandos oficiais (package.json)
- `npm run dev`
- `npm run build`
- `npm run start`
- `npm run lint`
- `npm run typecheck`
- `npm run test`

## Comandos nao existentes (nao inventar)
- Scripts adicionais fora da lista acima: nao oficiais. `TODO: preencher` se necessario criar.

## Checklist antes de PR
- [ ] Escopo pequeno.
- [ ] Lint executado (`npm run lint`).
- [ ] Typecheck executado (`npm run typecheck`).
- [ ] Testes executados (`npm run test`) quando aplicavel.
- [ ] Build executado (`npm run build`) para validar empacotamento.
- [ ] Sem segredo no diff.

## Seguranca
- Nao commitar `.env`, `.env.local` ou arquivos com segredo.
- Evitar expor dados sensiveis em logs de browser.
- Registrar lacunas com `TODO: preencher`.

## Lacunas atuais
- `TODO: preencher` padrao de testes obrigatorios por tipo de mudanca.
- `TODO: preencher` estrategia oficial de componentes compartilhados.
