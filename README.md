# MedHub — Medicina 2027.1 (5º Semestre)

Central pessoal de gestão de estudos para o 5º semestre de Medicina (2027.1), construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase**, **FSRS (`ts-fsrs`)**, **Notion** e **Google Agenda (Service Account)**.

## Configuração inicial

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Copie o arquivo de variáveis de ambiente e preencha suas credenciais:
   ```bash
   cp .env.example .env.local
   ```
3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

## Scripts disponíveis

- `npm run dev` — inicia o servidor de desenvolvimento em `http://localhost:3000`
- `npm run lint` — executa o ESLint
- `npm run build` — valida tipos e gera o build de produção
- `npm run start` — executa a aplicação em modo de produção
