# Banco de Dados (PostgreSQL) — Tabelas `questao_publica_*`

Abaixo estão comandos SQL para criar as tabelas **com prefixo obrigatório** `questao_publica_...`.

> Observação: você pode rodar isso via migração (ex.: node-pg-migrate, knex) ou direto no banco.

---

## 1) Tipos auxiliares (ENUMs)

```sql
-- Área de interesse (espelha o select do front)
DO $$ BEGIN
  CREATE TYPE questao_publica_area_interesse AS ENUM (
    'administrativo',
    'seguranca',
    'educacao',
    'saude',
    'tecnologia',
    'fiscal'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Status de assinatura (para futuro, mas já deixa pronto)
DO $$ BEGIN
  CREATE TYPE questao_publica_assinatura_status AS ENUM (
    'none',       -- sem plano (usado se você quiser criar um registro "vazio")
    'active',
    'canceled',
    'expired'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
```

---

## 2) Tabela de planos (catálogo)

```sql
CREATE TABLE IF NOT EXISTS questao_publica_plano (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo           TEXT NOT NULL UNIQUE,          -- ex.: essencial, pro, premium
  nome             TEXT NOT NULL,                 -- ex.: Essencial
  preco_centavos   INTEGER NOT NULL CHECK (preco_centavos > 0),
  moeda            TEXT NOT NULL DEFAULT 'BRL',
  periodicidade    TEXT NOT NULL DEFAULT 'monthly',
  ativo            BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Seed dos planos

```sql
INSERT INTO questao_publica_plano (codigo, nome, preco_centavos, moeda, periodicidade, ativo)
VALUES
  ('essencial', 'Essencial', 2900, 'BRL', 'monthly', TRUE),
  ('pro',       'Pro',       5900, 'BRL', 'monthly', TRUE),
  ('premium',   'Premium',   8900, 'BRL', 'monthly', TRUE)
ON CONFLICT (codigo) DO UPDATE SET
  nome = EXCLUDED.nome,
  preco_centavos = EXCLUDED.preco_centavos,
  moeda = EXCLUDED.moeda,
  periodicidade = EXCLUDED.periodicidade,
  ativo = EXCLUDED.ativo,
  atualizado_em = now();
```

---

## 3) Tabela de aluno (usuário)

```sql
CREATE TABLE IF NOT EXISTS questao_publica_aluno (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  nome_completo          TEXT NOT NULL,
  email                  TEXT NOT NULL UNIQUE,
  senha_hash             TEXT NOT NULL, -- bcrypt hash

  area_interesse         questao_publica_area_interesse NOT NULL,
  estado_uf              CHAR(2) NOT NULL CHECK (estado_uf ~ '^[A-Z]{2}$'),
  cidade                 TEXT NULL,
  telefone               TEXT NULL,

  termos_aceitos_em      TIMESTAMPTZ NOT NULL, -- obrigatório no cadastro

  criado_em              TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em          TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultimo_login_em        TIMESTAMPTZ NULL
);

-- Índice opcional (busca por email)
CREATE INDEX IF NOT EXISTS idx_qp_aluno_email ON questao_publica_aluno (email);
```

---

## 4) Tabela de assinatura do aluno (plano do aluno)

Recomendado para você conseguir:
- Manter histórico (quando assinou/cancelou).
- Controlar validade mensal.
- Permitir upgrades/downgrades.

O aluno “sem plano” simplesmente **não tem registro ativo**.

```sql
CREATE TABLE IF NOT EXISTS questao_publica_assinatura (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aluno_id              UUID NOT NULL REFERENCES questao_publica_aluno(id) ON DELETE CASCADE,
  plano_id              UUID NOT NULL REFERENCES questao_publica_plano(id),

  status                questao_publica_assinatura_status NOT NULL DEFAULT 'active',

  inicio_em             TIMESTAMPTZ NOT NULL DEFAULT now(),
  renova_em             TIMESTAMPTZ NULL, -- próxima renovação (mensal)
  fim_em                TIMESTAMPTZ NULL, -- se cancelada/expirada

  preco_centavos        INTEGER NOT NULL CHECK (preco_centavos > 0),
  moeda                 TEXT NOT NULL DEFAULT 'BRL',

  criado_em             TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qp_assinatura_aluno ON questao_publica_assinatura (aluno_id);
CREATE INDEX IF NOT EXISTS idx_qp_assinatura_status ON questao_publica_assinatura (status);

-- Garante no máximo 1 assinatura ativa por aluno (regra de negócio comum)
CREATE UNIQUE INDEX IF NOT EXISTS uq_qp_assinatura_ativa_por_aluno
  ON questao_publica_assinatura (aluno_id)
  WHERE status = 'active';
```

---

## 5) Observações rápidas

- Você vai precisar da extensão `pgcrypto` para `gen_random_uuid()`:
```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

- Se preferir **não criar** a tabela de assinatura agora, você pode:
  - colocar `plano_ativo_id UUID NULL REFERENCES questao_publica_plano(id)` dentro de `questao_publica_aluno`,
  - mas isso limita histórico/validade.

