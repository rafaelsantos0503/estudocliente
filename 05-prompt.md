# Prompt completo (para gerar/continuar o desenvolvimento)

Copie e cole este prompt para orientar a implementação (front Next + back Node) com o padrão `/functions/v1`.

---

Você é um engenheiro full-stack. Preciso implementar autenticação JWT + cadastro de aluno em uma plataforma de cursos/questões chamada “Questão Pública”. O front é Next.js e o back é Node.js (Express). Não usar Supabase.

## Objetivos
1) Implementar cadastro e login com JWT.
2) Persistir alunos em banco (PostgreSQL).
3) Definir planos mensais (Essencial 29, Pro 59, Premium 89) em tabela.
4) Aluno começa SEM plano ativo (sem registro de assinatura ativa).
5) Multi-tenant por usuário: cada aluno só vê os próprios dados.

## Padrão de rotas
- Backend deve expor endpoints em `/functions/v1/*`.
- Front deve centralizar chamadas num helper `http.ts` que:
  - normaliza base URL por `NEXT_PUBLIC_NODE_API_URL`
  - prefixa `/functions/v1`
  - envia JSON
  - injeta `Authorization: Bearer <token>` quando houver token salvo

## Campos de cadastro (frontend)
- Nome completo (obrigatório, name="signupName")
- Email (obrigatório, name="signupEmail")
- Senha (obrigatório, name="signupPassword")
- Confirmar senha (obrigatório, name="signupPasswordConfirm")
- Área de interesse (obrigatório: administrativo, seguranca, educacao, saude, tecnologia, fiscal; name="signupArea")
- Estado (obrigatório: UF; name="signupState")
- Cidade (opcional, name="signupCity")
- Telefone (opcional, name="signupPhone")
- Checkbox de termos (obrigatório para enviar; enviar aceitouTermos=true)

## Banco de dados (prefixo obrigatório nas tabelas)
Todas as tabelas devem começar com `questao_publica_`.

Crie pelo menos:
1) `questao_publica_aluno`
2) `questao_publica_plano`
Recomendado também:
3) `questao_publica_assinatura` (plano do aluno / histórico)

Regras:
- Email único
- Senha armazenada como bcrypt hash
- Salvar `termos_aceitos_em` no cadastro
- Seed dos planos:
  - essencial: 2900 centavos
  - pro: 5900
  - premium: 8900
  - periodicidade: monthly

## Endpoints necessários
### Auth
- `POST /functions/v1/auth/signup`:
  - cria aluno
  - retorna `{ accessToken, expiresIn, aluno, assinaturaAtiva: null }`
- `POST /functions/v1/auth/login`:
  - valida credenciais e retorna token + perfil
- `GET /functions/v1/auth/me` (protegido):
  - retorna perfil + assinatura ativa (ou null)

### Planos
- `GET /functions/v1/planos`:
  - lista planos
- (opcional) `POST /functions/v1/planos/assinar` (protegido):
  - cria assinatura ativa para o aluno

## JWT / segurança
- JWT deve ter `sub = aluno_id`
- Middleware `requireAuth` deve ler `Authorization: Bearer ...`, validar e anexar `req.auth.alunoId`
- Todas as rotas protegidas devem filtrar dados por `alunoId`

## Entregáveis esperados
1) Código do backend Express com:
  - validação (Zod)
  - bcrypt
  - jwt utils
  - rotas e controllers
  - acesso ao Postgres via `pg`
  - handler de erros padronizado
2) Ajustes no front Next:
  - implementar `http.ts`
  - trocar o cadastro/login localStorage-only por chamadas HTTP
  - salvar sessão em localStorage (`qs_user_session`, `qs_user_profile_v1`, `qs_user_registered`)
3) Fornecer exemplos de request/response e erros (`code/message`).

Implemente com boa organização de pastas e código pronto para evoluir.
