# PulseWatch

Sistema full-stack de monitoramento de uptime com Status Page pública, inspirado no UptimeRobot. Verifica sites e APIs em segundo plano, mede latência, calcula uptime, gerencia o ciclo de vida de incidentes e envia alertas via Webhook do Discord.

![Node.js](https://img.shields.io/badge/Node.js-ESM-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)

## Sumário

- [Preview](#preview)
- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Decisões técnicas](#decisões-técnicas)
- [Stack](#stack)
- [Modelagem de dados](#modelagem-de-dados)
- [Endpoints da API](#endpoints-da-api)
- [Como executar localmente](#como-executar-localmente)
- [Testes e build](#testes-e-build)
- [Autor](#autor)

## Preview

### Dashboard privado

![Dashboard privado](docs/dashboard.png)

### Status Page pública

![Status Page pública](docs/status-page.png)

### Cadastro

![Página de criação de conta](docs/register.png)

## Funcionalidades

### Monitoramento e incidentes

- Worker em segundo plano que verifica a fila a cada 10s e respeita o `intervalSeconds` de cada monitor.
- Requisições HTTP com timeout (`AbortSignal.timeout`) e medição de latência com `performance.now()`.
- Abertura automática de incidente (`OPEN`) na queda e resolução (`RESOLVED`) na recuperação.

### Alertas

- Detecção automática de URLs de Webhook do Discord.
- Embeds coloridos: vermelho na queda, verde na normalização (com a duração do downtime) e azul no teste.
- Fallback em JSON para webhooks genéricos.

### Status Page pública (`/`)

- Acesso sem login, com banner de status geral e cards de resumo.
- Barras das últimas 30 checagens com tooltip.
- Lista de incidentes recentes.
- Atualização automática a cada 30s.

### Dashboard privado (`/dashboard`)

- CRUD completo de monitores, com pausa e retomada.
- Checagem manual sob demanda.
- Página de detalhes (`/dashboard/monitors/[id]`) com gráfico de latência das últimas 60 checagens, barras de 45 slots e logs recentes.
- Edição e teste do webhook do Discord.

### Métricas

- Uptime (%) das últimas 24h.
- Latência média em milissegundos.
- Status global: `OPERATIONAL`, `DEGRADED` ou `MAJOR_OUTAGE`.
- Formatação da duração de indisponibilidade.

## Arquitetura

Monorepo com back-end e front-end independentes:

```text
pulse-watch/
├── api/    # API REST + Worker de monitoramento em segundo plano
└── web/    # Front-end (Status Page pública + Dashboard privado)
```

```mermaid
flowchart LR
    Web["web/ (Next.js)"] -->|"HTTP + cookie httpOnly"| API["api/ (Fastify)"]
    API --> DB[("PostgreSQL (Neon)")]
    Worker["Worker (em api/)"] --> DB
    Worker -->|"checagem HTTP"| Alvos["Sites e APIs monitorados"]
    Worker -->|"alertas"| Webhook["Discord / Webhook"]
```

## Decisões técnicas

### API separada em Fastify

O monitoramento é um processo contínuo, que não depende de requisições de usuários. Manter a API e o worker em `api/`, fora do Next.js, separa essa responsabilidade da interface e permite que cada lado evolua e seja publicado de forma independente.

### Controle de concorrência com `inFlight`

Uma checagem lenta pode ainda estar em execução quando o worker volta a ler a fila. Um `Set` em memória registra os monitores em andamento e impede checagens simultâneas duplicadas.

> [!NOTE]
> Esse controle vale para uma única instância. Escalar o worker horizontalmente exigiria uma coordenação compartilhada, como um lock distribuído ou uma fila.

### Transações do Prisma

A gravação do resultado e a mudança no estado do incidente usam `prisma.$transaction`. Se uma operação falhar, nenhuma é persistida, o que evita um histórico de checagens inconsistente com os incidentes.

### JWT em cookie `httpOnly`

O token não fica acessível ao JavaScript da página, o que reduz o risco de roubo de sessão em um ataque XSS. A medida não elimina o XSS em si, apenas limita seu impacto sobre o token.

### Endpoint público sanitizado

`GET /api/status` não expõe `userId` nem `webhookUrl`, mantendo dados internos fora da Status Page.

## Stack

| Camada | Tecnologias |
| --- | --- |
| Back-end | Node.js, TypeScript (ESM), Fastify 5 |
| Plugins Fastify | `@fastify/cors`, `@fastify/cookie`, `@fastify/jwt` |
| Banco e ORM | PostgreSQL (Neon), Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`, `pg`, `@prisma/prisma7`) |
| Validação e segurança | Zod (schemas e URLs HTTP/HTTPS), bcryptjs |
| Testes | `tsx`, `node:test`, `node:assert/strict` |
| Front-end | Next.js 16 (App Router, Turbopack), React, TypeScript |
| Interface | Tailwind CSS (tema dark), Recharts, Lucide React |

## Modelagem de dados

| Modelo | Responsabilidade | Principais campos |
| --- | --- | --- |
| `User` | Usuários autenticados | `name`, `email`, `passwordHash` |
| `Monitor` | Endpoints monitorados | `url`, `intervalSeconds`, `timeoutMs`, `expectedStatus`, `active`, `isPublic`, `status`, `webhookUrl`, `lastCheckedAt` |
| `Check` | Série temporal de checagens | `isUp`, `statusCode`, `responseTimeMs`, `errorMessage`, `checkedAt` |
| `Incident` | Histórico de quedas | `status`, `cause`, `startedAt`, `resolvedAt` |

- `Monitor.status`: `PENDING`, `UP`, `DOWN` ou `PAUSED`.
- `Incident.status`: `OPEN` ou `RESOLVED`.
- `Check` possui índice composto em `[monitorId, checkedAt desc]`, voltado à consulta do histórico recente de cada monitor.

## Endpoints da API

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Healthcheck com teste de conexão ao banco (`SELECT 1`) |
| `GET` | `/api/status` | Público | Dados sanitizados da Status Page |
| `POST` | `/api/auth/register` | Público | Cadastro de usuário |
| `POST` | `/api/auth/login` | Público | Autenticação |
| `POST` | `/api/auth/logout` | Sessão | Encerra a sessão |
| `GET` | `/api/auth/me` | Autenticado | Retorna o usuário atual |
| `GET` | `/api/monitors` | Autenticado | Lista os monitores |
| `POST` | `/api/monitors` | Autenticado | Cria um monitor |
| `GET` | `/api/monitors/:id` | Autenticado | Detalha um monitor |
| `PATCH` | `/api/monitors/:id` | Autenticado | Atualiza um monitor |
| `DELETE` | `/api/monitors/:id` | Autenticado | Remove um monitor |
| `POST` | `/api/monitors/:id/check` | Autenticado | Força uma checagem imediata |
| `POST` | `/api/monitors/:id/test-webhook` | Autenticado | Dispara um alerta de teste |

## Como executar localmente

Clone o repositório e use um terminal para cada aplicação.

### 1. API (porta 3333)

```bash
cd api
npm install
cp .env.example .env
```

Configure o `api/.env`:

```env
PORT=3333
DATABASE_URL="sua-string-de-conexao-postgresql"
JWT_SECRET="sua-chave-secreta"
FRONTEND_URL="http://localhost:3000"
```

Prepare o banco e inicie o servidor:

```bash
npx prisma7 migrate dev
npx prisma7 generate
npm run dev
```

### 2. Web (porta 3000)

```bash
cd web
npm install
cp .env.example .env.local
```

Configure o `web/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:3333
```

```bash
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

## Testes e build

Os testes unitários em `api/src/lib/metrics.test.ts` cobrem as métricas e regras de negócio. A partir da raiz do projeto:

```bash
# Testes
(cd api && npm test)

# Verificação de tipos da API
(cd api && npx tsc --noEmit)

# Build de produção do front-end
(cd web && npm run build)
```

## Autor

**Seu Nome**

[GitHub](https://github.com/SEU-USUARIO) · [LinkedIn](https://www.linkedin.com/in/SEU-PERFIL)