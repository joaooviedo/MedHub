# AGENTS.md — MedHub

## Visão Geral do Projeto

**MedHub** é uma plataforma pessoal de organização e otimização de estudos para o curso de **Medicina — 5º semestre (2027.1)**. O aplicativo centraliza revisões espaçadas, sincronização de anotações e gestão de agenda acadêmica em uma única interface web responsiva em português do Brasil (`pt-BR`).

## Stack Técnica

- **Framework:** Next.js (App Router) com React e TypeScript (`src/app`)
- **Estilização e UI:** Tailwind CSS v4 + `lucide-react` (fontes do sistema para garantir builds resilientes mesmo sem acesso externo a Google Fonts)
- **Qualidade de Código:** ESLint (`eslint-config-next`) e TypeScript estrito
- **Validação de Dados:** `zod`
- **Banco de Dados e Autenticação:** Supabase (`@supabase/supabase-js` e `@supabase/ssr`)
- **Repetição Espaçada:** FSRS via `ts-fsrs`
- **Integração com Notion:** `@notionhq/client` + suporte a webhooks validados via `NOTION_WEBHOOK_SECRET`
- **Integração com Google Agenda:** Google Calendar API autenticada via **Service Account** usando `google-auth-library`

## Integrações e Variáveis de Ambiente

Consulte `.env.example` para a lista completa de variáveis necessárias (nunca commite `.env.local` nem credenciais reais):

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **Notion:** `NOTION_API_KEY`, `NOTION_WEBHOOK_SECRET`
- **Google Agenda (Service Account):**
  - `GOOGLE_CALENDAR_ID`: ID do calendário compartilhado com a Service Account
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL`: e-mail da Service Account (`...@...iam.gserviceaccount.com`)
  - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: chave privada PEM da Service Account (tratar `\n` escapados ao carregar no servidor)

> **Segurança:** `NOTION_API_KEY`, `NOTION_WEBHOOK_SECRET`, `GOOGLE_CALENDAR_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL` e `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` são estritamente server-side (Route Handlers / Server Actions / Server Components) e nunca devem ser expostas ao cliente (`NEXT_PUBLIC_*`).

## Comandos Principais

```bash
npm install      # Instala dependências
npm run dev      # Inicia o servidor de desenvolvimento (http://localhost:3000)
npm run lint     # Executa o ESLint
npm run build    # Gera o build de produção e valida tipos
npm run start    # Executa o build de produção
```

## Convenções de Desenvolvimento

- Interface do usuário sempre em **pt-BR**, limpa, responsiva e acessível.
- Preferir fontes do sistema no CSS/Tailwind para evitar falhas de build em ambientes com rede restrita.
- Validar payloads de API, webhooks e formulários com `zod`.
- Manter credenciais e lógica de integração com Notion e Google Agenda isoladas no servidor (`src/lib/` + Route Handlers / Server Actions).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
