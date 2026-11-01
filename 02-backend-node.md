# Backend (Node.js + Express) — Etapas de Desenvolvimento (JWT + Cadastro + Planos)

Este guia assume:
- Node.js + Express (com TypeScript recomendado, mas opcional).
- PostgreSQL (via `pg`).
- Estrutura de rotas em `/functions/v1/*` para manter o padrão do outro projeto.

---

## Etapa 1 — Bootstrap do projeto

1. Criar projeto:
   - `npm init -y`
2. Dependências:
   - `express`, `cors`, `dotenv`
   - `pg`
   - `bcrypt`
   - `jsonwebtoken`
   - `zod` (validação)
3. Dev:
   - `typescript`, `ts-node-dev` (ou `nodemon`)
   - `@types/express`, `@types/jsonwebtoken`, `@types/bcrypt`, `@types/cors`

Estrutura sugerida:

```
src/
  server.ts
  config/env.ts
  db/
    pool.ts
    queries.ts
  http/
    errors.ts
    middleware/
      requireAuth.ts
  modules/
    auth/
      auth.routes.ts
      auth.controller.ts
      auth.service.ts
      auth.schemas.ts
    planos/
      planos.routes.ts
      planos.controller.ts
      planos.service.ts
  utils/
    jwt.ts
    password.ts
```

---

## Etapa 2 — Conexão com banco + migrações

1. Criar o banco e aplicar SQL do arquivo `01-banco-postgres.sql.md`.
2. Implementar `db/pool.ts` usando `DATABASE_URL`.
3. Criar funções de acesso:
   - `findAlunoByEmail(email)`
   - `createAluno(payload)`
   - `getPlanosAtivos()`
   - `createAssinatura(...)` (para quando implementar assinatura)
   - `getAssinaturaAtivaByAlunoId(alunoId)` (opcional)

---

## Etapa 3 — Segurança de senha e JWT

### 3.1 Hash de senha
- Usar `bcrypt.hash(password, saltRounds)` (ex.: 10–12).
- Comparar com `bcrypt.compare(password, senha_hash)`.

### 3.2 JWT
- Payload mínimo:
  - `sub` = `aluno_id`
- Claims úteis:
  - `iat`, `exp`
- Assinar com `JWT_SECRET` e `JWT_EXPIRES_IN`.

---

## Etapa 4 — Middleware de autenticação (multi-tenant)

Criar `requireAuth`:
1. Ler header `Authorization: Bearer <token>`
2. Verificar JWT
3. Extrair `alunoId` do `sub`
4. Anexar `req.auth = { alunoId }`
5. Em rotas protegidas, **usar sempre** `req.auth.alunoId` para filtrar dados.

---

## Etapa 5 — Rotas de autenticação

Base: `/functions/v1/auth`

### 5.1 `POST /signup`
Objetivo: criar aluno e retornar token.

**Regras:**
- `email` único
- `senha` mínima (ex.: >= 8)
- `termos` obrigatório (no back você recebe boolean e grava `termos_aceitos_em = now()`)

**Passos:**
1. Validar payload (Zod)
2. Verificar se email já existe
3. Hash da senha
4. Inserir aluno
5. Gerar JWT
6. Responder com:
   - `accessToken`
   - `aluno` (perfil “seguro” sem senha_hash)
   - `assinaturaAtiva` (nulo no cadastro)

### 5.2 `POST /login`
1. Validar payload
2. Buscar aluno por email
3. Comparar senha
4. Atualizar `ultimo_login_em`
5. Retornar JWT + perfil

### 5.3 `GET /me` (protegida)
- Retorna perfil + assinatura ativa (se existir).

---

## Etapa 6 — Rotas de planos

Base: `/functions/v1/planos`

### 6.1 `GET /` (pública)
- Lista planos ativos (catálogo).

### 6.2 `POST /assinar` (protegida, opcional para MVP)
- Cria assinatura ativa para o aluno.
- Regras iniciais (sem pagamento):
  - um aluno não pode ter 2 assinaturas ativas
  - `renova_em = now() + interval '1 month'` (mensal)
  - `preco_centavos` deve copiar do plano no momento da compra

---

## Etapa 7 — Padronização de erros

Formato recomendado:
```json
{
  "error": {
    "code": "EMAIL_ALREADY_EXISTS",
    "message": "Já existe um usuário com este email."
  }
}
```

Mapeamento:
- 400: validação
- 401: sem token / token inválido
- 409: conflito (email duplicado)
- 500: erro inesperado

---

## Etapa 8 — Testes rápidos (mínimo)

- Signup:
  - ok
  - email duplicado
  - senha fraca
  - termos = false
- Login:
  - ok
  - senha inválida
- Protegidas:
  - token ausente
  - token inválido

---

## Etapa 9 — Checklist de produção (curto)

- `JWT_SECRET` forte
- CORS restrito
- Rate limit (ex.: login)
- Logs sem vazar senha/token
- TLS (HTTPS) em produção

