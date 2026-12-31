# MedHub — Medicina 2027.1 (5º Semestre)

Plataforma pessoal de organização e otimização de estudos para o **5º semestre de Medicina (2027.1)**, centralizando revisões espaçadas (FSRS), sincronização de anotações no Notion e agenda acadêmica via Google Agenda.

## Stack

- **Next.js (App Router)** + React + TypeScript
- **Tailwind CSS v4** + `lucide-react` (fontes do sistema para builds resilientes)
- **Supabase** (`@supabase/supabase-js` e `@supabase/ssr`)
- **Repetição Espaçada:** FSRS com `ts-fsrs`
- **Notion:** `@notionhq/client` + webhooks com `NOTION_WEBHOOK_SECRET`
- **Google Agenda:** autenticação via Service Account com `google-auth-library`
- **Validação:** `zod`

## Configuração Inicial

1. Instale as dependências:

```bash
npm install
```

2. Copie o arquivo de variáveis de ambiente e preencha suas credenciais locais (sem commitar `.env.local`):

```bash
cp .env.example .env.local
```

3. Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

## Scripts Disponíveis

- `npm run dev` — inicia o servidor de desenvolvimento (`http://localhost:3000`)
- `npm run lint` — executa o ESLint
- `npm run build` — valida tipos e gera o build de produção
- `npm run start` — executa o build de produção
