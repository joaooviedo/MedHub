import {
  ArrowRight,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  Database,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";

const modules = [
  {
    id: "modulo-fsrs",
    icon: Brain,
    title: "Revisão Espaçada (FSRS)",
    subtitle: "Algoritmo ts-fsrs",
    description:
      "Priorize o que realmente está próximo do esquecimento. Intervalos adaptativos calibrados para a carga teórica e clínica do 5º semestre.",
  },
  {
    id: "modulo-notion",
    icon: BookOpen,
    title: "Anotações no Notion",
    subtitle: "API oficial + Webhooks",
    description:
      "Sincronize resumos de aulas, discussões de casos e materiais de estudo diretamente do seu workspace no Notion com validação segura.",
  },
  {
    id: "modulo-agenda",
    icon: Calendar,
    title: "Agenda Acadêmica",
    subtitle: "Google Agenda (Service Account)",
    description:
      "Acompanhe provas, ambulatórios, seminários e blocos de estudo sincronizados via servidor com o calendário do semestre.",
  },
];

const stackItems = [
  { label: "Framework", value: "Next.js (App Router) + React + TypeScript" },
  { label: "Banco e Auth", value: "Supabase (@supabase/ssr)" },
  { label: "Repetição Espaçada", value: "FSRS com ts-fsrs" },
  {
    label: "Integrações",
    value: "Notion API & Google Calendar (Service Account)",
  },
  { label: "Validação e UI", value: "Zod, Tailwind CSS v4 e Lucide" },
];

const setupChecklist = [
  {
    step: "01",
    title: "Configurar credenciais locais",
    detail:
      "Crie .env.local a partir de .env.example com as chaves do Supabase, Notion e Service Account do Google Agenda.",
  },
  {
    step: "02",
    title: "Modelar disciplinas e revisões",
    detail:
      "Estruture as matérias de Medicina 2027.1, tópicos de estudo e histórico de cartões FSRS no banco de dados.",
  },
  {
    step: "03",
    title: "Ativar sincronizações server-side",
    detail:
      "Conecte o webhook do Notion e a leitura autenticada do Google Agenda nas rotas de API seguras.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6 sm:px-8">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-sm dark:text-slate-950"
            >
              <Stethoscope className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-semibold tracking-tight leading-none">
                MedHub
              </span>
              <span className="mt-1 text-xs text-foreground-muted leading-none">
                Medicina · 5º Semestre
              </span>
            </div>
          </div>

          <nav
            aria-label="Navegação principal"
            className="flex items-center gap-6 text-sm font-medium text-foreground-muted"
          >
            <a
              id="nav-modulos"
              href="#modulos"
              className="transition-colors hover:text-foreground"
            >
              Módulos
            </a>
            <a
              id="nav-ambiente"
              href="#ambiente"
              className="transition-colors hover:text-foreground"
            >
              Ambiente
            </a>
            <span className="hidden rounded-md bg-surface-muted px-2.5 py-1 font-mono text-xs text-foreground-muted sm:inline-block">
              2027.1
            </span>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-14 sm:px-8 sm:py-20">
        <section
          aria-labelledby="hero-title"
          className="flex max-w-3xl flex-col gap-6"
        >
          <p className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-accent">
            Medicina · 5º Semestre · Período 2027.1
          </p>

          <h1
            id="hero-title"
            className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]"
          >
            MedHub — Medicina 2027.1 (5º Semestre)
          </h1>

          <p className="text-base leading-relaxed text-foreground-muted sm:text-lg">
            Sua central pessoal de organização e otimização de estudos. Um único
            espaço para conduzir revisões espaçadas com FSRS, manter suas
            anotações do Notion sincronizadas e acompanhar a agenda acadêmica do
            semestre sem distrações.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              id="cta-explorar-modulos"
              href="#modulos"
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:text-slate-950"
            >
              Explorar pilares do MedHub
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              id="cta-ver-configuracao"
              href="#ambiente"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Ver checklist inicial
            </a>
          </div>
        </section>

        <section
          id="modulos"
          aria-labelledby="modulos-title"
          className="scroll-mt-24 flex flex-col gap-6"
        >
          <div className="flex flex-col gap-1.5 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="modulos-title"
                className="text-xl font-semibold tracking-tight text-foreground"
              >
                Pilares da plataforma
              </h2>
              <p className="mt-1 text-sm text-foreground-muted">
                Fluxo integrado entre estudo ativo, base de conhecimento e
                planejamento semanal.
              </p>
            </div>
            <span className="font-mono text-xs text-foreground-muted">
              3 integrações centrais
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {modules.map(({ id, icon: Icon, title, subtitle, description }) => (
              <article
                key={id}
                id={id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Icon
                      className="h-5 w-5"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-base font-semibold tracking-tight text-foreground">
                    {title}
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-accent">
                    {subtitle}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-foreground-muted">
                    {description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          id="ambiente"
          aria-labelledby="ambiente-title"
          className="scroll-mt-24 grid gap-6 lg:grid-cols-12"
        >
          <div className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-7 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
                <Database
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                <h2 id="ambiente-title">Base técnica instalada</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
                Todas as dependências essenciais estão configuradas e prontas
                para o desenvolvimento dos módulos do semestre.
              </p>

              <dl className="mt-6 divide-y divide-border text-sm">
                {stackItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <dt className="text-foreground-muted">{item.label}</dt>
                    <dd className="font-medium text-foreground sm:text-right">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-surface-muted p-3.5 text-xs leading-relaxed text-foreground-muted">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>
                Credenciais do Notion e da Service Account do Google Agenda
                permanecem isoladas exclusivamente no servidor.
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-7 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Próximos passos do projeto
                </h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  Roteiro inicial para colocar o fluxo completo de estudos em
                  operação.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Pronto para codar
              </span>
            </div>

            <ol className="mt-6 divide-y divide-border">
              {setupChecklist.map((item) => (
                <li
                  key={item.step}
                  className="flex items-start gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted font-mono text-xs font-semibold text-accent">
                    {item.step}
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-foreground-muted">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/80 bg-surface/60">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-start justify-between gap-2 px-6 py-6 text-xs text-foreground-muted sm:flex-row sm:items-center sm:px-8">
          <p className="font-medium text-foreground">
            MedHub — Medicina 2027.1 (5º Semestre)
          </p>
          <p>Next.js App Router · Supabase · FSRS · Notion · Google Agenda</p>
        </div>
      </footer>
    </div>
  );
}
