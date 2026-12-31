import {
  BookOpenCheck,
  CalendarDays,
  Database,
  FileText,
  KeyRound,
  Stethoscope,
} from "lucide-react";

const PILLARS = [
  {
    id: "pillar-fsrs",
    title: "Revisões Espaçadas (FSRS)",
    description:
      "Algoritmo adaptativo com ts-fsrs para priorizar conteúdos de maior rendimento e consolidar a memória de longo prazo ao longo do semestre.",
    tag: "ts-fsrs",
    icon: BookOpenCheck,
  },
  {
    id: "pillar-notion",
    title: "Sincronização com Notion",
    description:
      "Conexão direta com resumos, cadernos de aula e checklists via API oficial e webhooks assinados para atualização contínua.",
    tag: "@notionhq/client",
    icon: FileText,
  },
  {
    id: "pillar-calendar",
    title: "Google Agenda via Service Account",
    description:
      "Integração segura no servidor para acompanhar provas, ambulatórios, plantões e blocos dedicados de revisão sem depender de login manual.",
    tag: "google-auth-library",
    icon: CalendarDays,
  },
  {
    id: "pillar-supabase",
    title: "Persistência e Validação",
    description:
      "Banco relacional e autenticação com Supabase SSR aliados a contratos de dados validados com Zod em cada integração.",
    tag: "Supabase + Zod",
    icon: Database,
  },
] as const;

const CHECKLIST = [
  {
    step: "01",
    title: "Configurar variáveis de ambiente",
    detail:
      "Copie .env.example para .env.local e preencha as credenciais de Supabase, Notion e Google Agenda.",
  },
  {
    step: "02",
    title: "Compartilhar o calendário com a Service Account",
    detail:
      "Conceda permissão ao GOOGLE_SERVICE_ACCOUNT_EMAIL no calendário correspondente ao GOOGLE_CALENDAR_ID.",
  },
  {
    step: "03",
    title: "Conectar disciplinas do 5º semestre",
    detail:
      "Estruture as tabelas no Supabase e vincule as bases do Notion para iniciar o ciclo de revisões FSRS.",
  },
] as const;

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]"
            >
              <Stethoscope className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-base font-semibold tracking-tight">
              MedHub
            </span>
          </div>

          <p className="text-xs font-medium tracking-wide text-[var(--muted)] sm:text-sm">
            Medicina · 2027.1 · 5º Semestre
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-14 sm:px-8 sm:py-20">
        <section aria-labelledby="hero-title" className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Ambiente Acadêmico Inicializado
          </p>
          <h1
            id="hero-title"
            className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[var(--foreground)] sm:text-5xl sm:leading-[1.12]"
          >
            MedHub — Medicina 2027.1 (5º Semestre)
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
            Central pessoal de estudos projetada para integrar revisões
            espaçadas, anotações do Notion e compromissos do Google Agenda em
            uma rotina clara, previsível e orientada ao ritmo do ciclo clínico.
          </p>
        </section>

        <section
          aria-labelledby="modules-heading"
          className="mt-14 border-t border-[var(--border)] pt-10"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h2
              id="modules-heading"
              className="text-sm font-semibold uppercase tracking-[0.1em] text-[var(--muted)]"
            >
              Arquitetura do Semestre
            </h2>
            <span className="text-xs text-[var(--muted)]">
              Next.js App Router · TypeScript · Tailwind CSS
            </span>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article
                  key={pillar.id}
                  id={pillar.id}
                  className="flex flex-col justify-between bg-[var(--surface)] p-6 transition-colors duration-150 hover:bg-[var(--surface-subtle)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]"
                      >
                        <Icon className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <code className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--muted)]">
                        {pillar.tag}
                      </code>
                    </div>
                    <h3 className="mt-4 text-base font-semibold tracking-tight text-[var(--foreground)]">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                      {pillar.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section
          aria-labelledby="setup-heading"
          className="mt-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound
              aria-hidden="true"
              className="h-4 w-4 text-[var(--accent)]"
              strokeWidth={2}
            />
            <h2
              id="setup-heading"
              className="text-base font-semibold tracking-tight text-[var(--foreground)]"
            >
              Próximos passos de configuração
            </h2>
          </div>

          <ol className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-3">
            {CHECKLIST.map((item) => (
              <li key={item.step} className="flex flex-col gap-1.5">
                <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                  {item.step}
                </span>
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-[var(--muted)]">
                  {item.detail}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>MedHub — Medicina 2027.1 (5º Semestre)</span>
          <span>Repositório pronto para desenvolvimento</span>
        </div>
      </footer>
    </div>
  );
}
