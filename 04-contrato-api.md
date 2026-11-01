# Contrato de API (JSON) — `/functions/v1/*`

Base URL:
- `NEXT_PUBLIC_NODE_API_URL` (ex.: `http://localhost:3001`)
- Prefixo: `/functions/v1`

---

## Auth

### POST `/functions/v1/auth/signup`

Request:
```json
{
  "nomeCompleto": "Fulano de Tal",
  "email": "fulano@email.com",
  "senha": "umaSenhaForte123",
  "areaInteresse": "tecnologia",
  "estadoUf": "SP",
  "cidade": "São Paulo",
  "telefone": "(11) 99999-9999",
  "aceitouTermos": true
}
```

Response 200:
```json
{
  "accessToken": "jwt...",
  "expiresIn": 604800,
  "aluno": {
    "id": "uuid",
    "nomeCompleto": "Fulano de Tal",
    "email": "fulano@email.com",
    "areaInteresse": "tecnologia",
    "estadoUf": "SP",
    "cidade": "São Paulo",
    "telefone": "(11) 99999-9999",
    "criadoEm": "2026-01-01T12:00:00.000Z"
  },
  "assinaturaAtiva": null
}
```

Erros comuns:
- 400 `VALIDATION_ERROR`
- 409 `EMAIL_ALREADY_EXISTS`

---

### POST `/functions/v1/auth/login`

Request:
```json
{
  "email": "fulano@email.com",
  "senha": "umaSenhaForte123"
}
```

Response 200:
```json
{
  "accessToken": "jwt...",
  "expiresIn": 604800,
  "aluno": { "...": "..." },
  "assinaturaAtiva": null
}
```

Erros:
- 401 `INVALID_CREDENTIALS`

---

### GET `/functions/v1/auth/me` (protegida)

Headers:
- `Authorization: Bearer <accessToken>`

Response 200:
```json
{
  "aluno": { "...": "..." },
  "assinaturaAtiva": {
    "plano": {
      "codigo": "pro",
      "nome": "Pro",
      "precoCentavos": 5900,
      "moeda": "BRL",
      "periodicidade": "monthly"
    },
    "status": "active",
    "inicioEm": "2026-01-01T12:00:00.000Z",
    "renovaEm": "2026-02-01T12:00:00.000Z"
  }
}
```

---

## Planos

### GET `/functions/v1/planos`

Response 200:
```json
{
  "planos": [
    { "codigo": "essencial", "nome": "Essencial", "precoCentavos": 2900, "moeda": "BRL", "periodicidade": "monthly" },
    { "codigo": "pro", "nome": "Pro", "precoCentavos": 5900, "moeda": "BRL", "periodicidade": "monthly" },
    { "codigo": "premium", "nome": "Premium", "precoCentavos": 8900, "moeda": "BRL", "periodicidade": "monthly" }
  ]
}
```

---

### POST `/functions/v1/planos/assinar` (protegida, opcional)

Request:
```json
{
  "planoCodigo": "pro"
}
```

Response 200:
```json
{
  "assinaturaAtiva": {
    "id": "uuid",
    "status": "active",
    "inicioEm": "2026-01-01T12:00:00.000Z",
    "renovaEm": "2026-02-01T12:00:00.000Z",
    "plano": { "codigo": "pro", "nome": "Pro", "precoCentavos": 5900, "moeda": "BRL", "periodicidade": "monthly" }
  }
}
```

Erros:
- 409 `ALREADY_HAS_ACTIVE_SUBSCRIPTION`
- 404 `PLAN_NOT_FOUND`

