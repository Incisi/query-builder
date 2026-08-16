# Query Builder v2.0

Construtor visual de queries SQL multi-banco com sistema de autenticação, painel administrativo e deploy via CapRover.

## Funcionalidades

### Core
- **Schema Explorer** — Visualização interativa de tabelas, colunas, tipos e parâmetros (PK, FK, NOT NULL, UNIQUE, IDENTITY, DEFAULT)
- **Script Builder** — Construtor visual de SQL com suporte a SELECT, INSERT, UPDATE, DELETE
- **JOINs visuais** — INNER, LEFT e RIGHT JOIN com condições ON configuráveis e suporte a subqueries
- **CTEs visuais** — Blocos WITH encadeados com hierarquia top-down (sem dependência circular)
- **IF/ELSE IF** — Blocos condicionais (SQL Server)
- **CASE WHEN** — Colunas calculadas com lógica condicional
- **DECLARE** — Variáveis com tipagem

### Multi-Banco
- SQL Server (NOLOCK, READ COMMITTED, TOP, DECLARE, IF/ELSE)
- PostgreSQL (LIMIT, `::` cast, COALESCE)
- BigQuery (LIMIT, IFNULL, DECLARE DEFAULT)
- MySQL (LIMIT, IFNULL)
- Oracle (FETCH FIRST, NVL, TO_DATE)

### Novas Funcionalidades
- **Type Casting** — Seletor de cast por coluna (TRIM, UPPER, LOWER, ISO Date, DECIMAL, INT, VARCHAR) com adaptação automática por dialeto
- **SQL Linter** — Validação lógica em tempo real (DELETE sem WHERE, SELECT * sem LIMIT, etc.)
- **Repositório de Scripts** — Salvar, versionar e reutilizar queries
- **Login e Autenticação** — JWT com controle de acesso
- **Painel Admin** — Gerenciamento de usuários e upload de schemas
- **Responsividade** — Layout adaptativo para desktop, tablet e mobile

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Front-end | React 18, React Router 6, Vite 6, Axios |
| Back-end | Express 4, better-sqlite3, JWT, bcryptjs |
| Infra | Docker, CapRover, GitHub Actions |

## Estrutura do Projeto

```
query-builder/
├── client/                  # React (Vite)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Auth/        # Login, ChangePassword
│   │   │   ├── Dashboard/   # Página principal
│   │   │   ├── SchemaExplorer/  # Grid de tabelas
│   │   │   ├── QueryBuilder/    # Modal do Script Builder
│   │   │   ├── AdminPanel/      # Gerenciamento de users/schemas
│   │   │   ├── Layout/          # UserMenu
│   │   │   └── common/          # SearchableSelect
│   │   ├── contexts/        # AuthContext, SchemaContext
│   │   ├── services/        # Axios API client
│   │   ├── styles/          # CSS global
│   │   └── utils/           # sqlEngine (geração multi-dialeto)
│   └── index.html
├── server/                  # Express API
│   ├── src/
│   │   ├── config/          # database.js (SQLite)
│   │   ├── middleware/      # auth.js (JWT)
│   │   ├── routes/          # auth, admin, schemas, scripts
│   │   └── index.js
│   └── data/                # SQLite DB (gitignored)
├── .github/workflows/       # CI/CD
├── Dockerfile               # Multi-stage build
├── compose.yaml             # Docker Compose
├── captain-definition       # CapRover
└── README.md
```

## Setup Local

### Pré-requisitos
- Node.js 20+
- npm 10+

### Instalação

```bash
# Instalar dependências
cd server && npm install && cd ..
cd client && npm install && cd ..

# Configurar env (opcional)
cp server/.env.example server/.env
# Edite JWT_SECRET

# Dev mode (server + client simultâneos)
npm install          # instala concurrently
npm run dev
```

O server roda em `http://localhost:3001` e o client em `http://localhost:5173`.

### Primeiro acesso
O sistema cria automaticamente um admin:
- **E-mail:** `admin@mentor.local`
- **Senha:** `Admin@123`

Faça login, acesse o painel Admin (⚙), crie usuários e faça upload dos schemas JSON.

## Docker

```bash
# Build e run
docker compose up -d

# Acesse http://localhost:3001
```

Dados persistem no volume `mentor-data`.

## Deploy (CapRover)

1. Configure os secrets no GitHub:
   - `CAPROVER_SERVER` — URL do CapRover (ex: `https://captain.seudominio.com`)
   - `APP_NAME` — Nome do app no CapRover
   - `CAPROVER_APP_TOKEN` — Token do app

2. Push para `main` — o deploy é automático via GitHub Actions.

3. No CapRover, configure a variável `JWT_SECRET` e crie um volume persistente para `/app/server/data`.

## Formato do Schema JSON

O sistema aceita dois formatos de entrada:

### Formato com wrapper
```json
{
  "DatabaseSchema": [
    {
      "Schema": "dbo",
      "Tabela": "TB_EXEMPLO",
      "Colunas": [
        {
          "Ordem": 1,
          "Coluna": "ID",
          "Tipo de Dado": "int",
          "Parametros": [
            { "value": "PRIMARY KEY" },
            { "value": "NOT NULL" }
          ]
        }
      ]
    }
  ]
}
```

### Formato array direto
```json
[
  {
    "Schema": "public",
    "Tabela": "tb_analise",
    "Colunas": [
      {
        "Ordem": 1,
        "Coluna": "ana_id",
        "Tipo de Dado": "integer(32,0)",
        "Parametros": ["PRIMARY KEY", "NOT NULL", "AUTO INCREMENT"]
      }
    ]
  }
]
```

Parâmetros podem ser objetos `{ "value": "..." }` ou strings diretas. O sistema normaliza automaticamente.

## API Endpoints

| Método | Rota | Descrição | Auth |
|--------|------|-----------|------|
| POST | /api/auth/login | Login | — |
| POST | /api/auth/change-password | Alterar senha | User |
| GET | /api/auth/me | Dados do usuário logado | User |
| GET | /api/schemas | Listar schemas | User |
| GET | /api/schemas/:id | Detalhe do schema | User |
| POST | /api/schemas | Upload de schema | Admin |
| PUT | /api/schemas/:id | Atualizar schema | Admin |
| DELETE | /api/schemas/:id | Remover schema | Admin |
| GET | /api/admin/users | Listar usuários | Admin |
| POST | /api/admin/users | Criar usuário | Admin |
| PUT | /api/admin/users/:id | Editar usuário | Admin |
| POST | /api/admin/users/:id/reset-password | Resetar senha | Admin |
| DELETE | /api/admin/users/:id | Remover usuário | Admin |
| GET | /api/scripts | Listar scripts | User |
| GET | /api/scripts/:id | Detalhe do script | User |
| POST | /api/scripts | Salvar script | User |
| POST | /api/scripts/:id/new-version | Nova versão | User |
| DELETE | /api/scripts/:id | Remover script | User |
