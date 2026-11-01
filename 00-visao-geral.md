# Questão Pública — Autenticação JWT + Cadastro de Aluno (Visão Geral)

Este pacote descreve **as etapas de desenvolvimento** (front Next.js + back Node.js/Express) para implementar:

- Cadastro de aluno (signup) com os campos do formulário.
- Login (signin) com **JWT**.
- Persistência no banco de dados (sugestão: **PostgreSQL**).
- Modelo “multitenant por usuário” (cada aluno só enxerga seus próprios dados).
- Planos mensais (Essencial/Pro/Premium) definidos em tabela e **aluno inicia sem plano ativo**.

## Requisitos funcionais

### Cadastro (Aluno)
Campos do formulário:
- Nome completo (obrigatório)
- Email (obrigatório; único)
- Senha (obrigatório; hash no banco)
- Confirmar senha (validação no front; não persiste)
- Área de interesse (obrigatório)
- Estado (UF) (obrigatório)
- Cidade (opcional)
- Telefone (opcional)
- Checkbox de aceite dos termos (obrigatório; gravar timestamp)

Fluxo:
1. Usuário preenche formulário e aceita termos.
2. Front chama `POST /functions/v1/auth/signup`.
3. Back valida, cria o aluno no banco, retorna `accessToken` (JWT) + dados do aluno.
4. Front salva sessão (token + profile) e redireciona.

### Login
1. Usuário informa email e senha.
2. Front chama `POST /functions/v1/auth/login`.
3. Back valida credenciais e retorna JWT + perfil.

### Planos
Planos mensais:
- Essencial — R$ 29/mês
- Pro — R$ 59/mês
- Premium — R$ 89/mês

O aluno **começa sem plano**. Quando assinar no futuro:
- Criar um registro de assinatura (recomendado) ou preencher “plano atual” do aluno.

## Requisitos não-funcionais / arquitetura

- **Node.js (Express)** como backend.
- **JWT** como mecanismo de autenticação.
- **bcrypt** para hash de senha.
- **Validação** de payload (ex.: Zod).
- **Erro padronizado** (HTTP status + JSON com `code`/`message`).
- **CORS** permitindo o domínio do Next.
- Padronização de rotas: `/functions/v1/*` (espelhando o estilo do outro projeto).

## Variáveis de ambiente

### Front (Next.js) — `.env.local`
- `NEXT_PUBLIC_NODE_API_URL=http://localhost:3001`
- (opcional) `NEXT_PUBLIC_APP_ENV=local`

### Back (Node/Express) — `.env`
- `PORT=3001`
- `DATABASE_URL=postgres://USER:PASS@localhost:5432/questao_publica`
- `JWT_SECRET=troque_isto_por_um_valor_forte`
- `JWT_EXPIRES_IN=7d`
- `CORS_ORIGIN=http://localhost:3000`

## Convenções de multi-tenant “por usuário”
- O JWT deve conter `sub = aluno_id`.
- Toda rota protegida usa middleware `requireAuth` para extrair `aluno_id`.
- Toda query que lê/escreve dados “do usuário” filtra por `aluno_id`.

## Onde estão os detalhes?
- **Banco / SQL:** `01-banco-postgres.sql.md`
- **Back (Node/Express):** `02-backend-node.md`
- **Front (Next):** `03-frontend-next.md`
- **Contrato de API:** `04-contrato-api.md`
- **Prompt completo para gerar/continuar o desenvolvimento:** `05-prompt.md`
