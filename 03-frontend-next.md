# Frontend (Next.js) — Etapas para integrar com o Back (JWT)

O seu fluxo atual de cadastro está “local” (grava `localStorage`). Para integrar de verdade:

1. Criar um helper `http.ts` (ou adaptar o existente) que:
   - Use `NEXT_PUBLIC_NODE_API_URL`
   - Prefixe `/functions/v1`
   - Envie JSON
   - Anexe `Authorization: Bearer <token>` quando existir

2. Substituir `handleSignupSubmit` do `LoginMenu.tsx` para:
   - Ler campos do formulário
   - Validar:
     - obrigatórios
     - senha = confirmação
     - checkbox termos marcado
   - Chamar `POST /functions/v1/auth/signup`
   - Salvar sessão no `localStorage`
   - Redirecionar

3. Substituir `handleLoginSubmit` para:
   - Chamar `POST /functions/v1/auth/login`
   - Salvar sessão no `localStorage`
   - Redirecionar

---

## Sugestão de `http.ts` (padrão do outro projeto)

- `apiBase = process.env.NEXT_PUBLIC_NODE_API_URL`
- `basePath = /functions/v1`

Comportamento:
- Se houver `token` no `localStorage`, incluir header Authorization.
- Se `res.ok` for falso, ler JSON e disparar erro com `code/message`.

---

## Chaves de localStorage (compatíveis com o que você já usa)

Você já usa:
- `qs_user_registered`
- `qs_user_profile_v1`
- `qs_user_session`

Sugestão:
- `qs_user_registered = "true"`
- `qs_user_profile_v1 = JSON.stringify({ id, nome_completo, email, area_interesse, estado_uf, ... })`
- `qs_user_session = JSON.stringify({ accessToken, expiresAt })`

> Importante: **não salve senha** nem qualquer segredo.

---

## Exibição “sem plano”
Após login/cadastro, o back pode retornar `assinaturaAtiva: null`.
No front:
- Mostrar CTA “Assinar um plano”.
- Permitir visualizar apenas o que for gratuito (se existir).

---

## Fluxo de planos (opcional agora)
- Tela lista planos:
  - `GET /functions/v1/planos`
- Assinar:
  - `POST /functions/v1/planos/assinar` com `planoCodigo` ou `planoId`

---

## Checklist front
- Mensagens de erro amigáveis por `error.code`
- Loading state no submit
- Bloquear múltiplos submits
- Sanitizar/normalizar email (trim/lowercase) antes de enviar

