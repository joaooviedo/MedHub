"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Sparkles,
} from "lucide-react";
import { IntegrationsStatusCard } from "@/components/IntegrationsStatusCard";
import { useMedHub } from "@/lib/medhub-store";
import {
  diffDaysFromToday,
  ENROLLMENT_STATUS_META,
  EVENT_TYPE_META,
  formatDatePtBR,
  formatDateRangePtBR,
  formatScheduleSlots,
  WEEKDAY_SHORT,
} from "@/lib/mock-data";
import type { SemesterCode, WeeklyScheduleSlot } from "@/lib/types";

const WEEKDAYS: Array<WeeklyScheduleSlot["day"]> = [1, 2, 3, 4, 5];

const emptySubscribe = () => () => {};

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DashboardView() {
  const {
    data,
    activeSemester,
    activeSemesterCode,
    setActiveSemesterCode,
    getOfferingsForSemester,
  } = useMedHub();

  // Calculado somente no cliente via useSyncExternalStore (seguro para Cache Components e hidratação)
  const todayIso = useSyncExternalStore(
    emptySubscribe,
    getTodayIsoLocal,
    () => null
  );

  const offerings = useMemo(
    () => getOfferingsForSemester(activeSemesterCode),
    [getOfferingsForSemester, activeSemesterCode]
  );

  const stats = useMemo(() => {
    let confirmadas = 0;
    let previstas = 0;
    let aDefinir = 0;
    let anuais = 0;

    for (const item of offerings) {
      if (item.link.enrollment_status === "confirmada") confirmadas += 1;
      else if (item.link.enrollment_status === "prevista") previstas += 1;
      else aDefinir += 1;
      if (item.subject.periodicity === "anual") anuais += 1;
    }

    return {
      total: offerings.length,
      confirmadas,
      previstas,
      aDefinir,
      anuais,
    };
  }, [offerings]);

  const countdown = useMemo(() => {
    if (!todayIso) {
      return {
        label: "Início das aulas",
        value: formatDatePtBR(activeSemester.start_date),
        detail: `${activeSemester.school_days_count} dias letivos previstos`,
        badge: "Carregando contagem…",
      };
    }

    const daysToStart = diffDaysFromToday(activeSemester.start_date, todayIso);
    const daysToEnd = diffDaysFromToday(activeSemester.end_date, todayIso);

    if (daysToStart > 1) {
      return {
        label: "Faltam para o início das aulas",
        value: `${daysToStart} dias`,
        detail: `Início em ${formatDatePtBR(activeSemester.start_date)} · Término em ${formatDatePtBR(activeSemester.end_date)}`,
        badge: "Pré-semestre",
      };
    }
    if (daysToStart === 1) {
      return {
        label: "Contagem regressiva",
        value: "Amanhã",
        detail: `As aulas começam em ${formatDatePtBR(activeSemester.start_date)}`,
        badge: "Começa amanhã",
      };
    }
    if (daysToStart === 0) {
      return {
        label: "Primeiro dia letivo",
        value: "Hoje!",
        detail: `Bom início de ${activeSemester.name}`,
        badge: "Em andamento",
      };
    }
    if (daysToEnd >= 0) {
      return {
        label: "Restam para o término do período",
        value: `${daysToEnd} dias`,
        detail: `Exames finais: ${formatDateRangePtBR(activeSemester.exam_start_date, activeSemester.exam_end_date)}`,
        badge: "Período em andamento",
      };
    }
    return {
      label: "Período letivo concluído",
      value: activeSemester.code.replace(".", "/"),
      detail: `Encerrado em ${formatDatePtBR(activeSemester.end_date)}`,
      badge: "Encerrado",
    };
  }, [activeSemester, todayIso]);

  const subjectById = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const upcomingAssessments = useMemo(() => {
    const assessmentTypes = new Set(["prova", "trabalho", "seminario"]);
    const semesterAssessments = data.calendarEvents
      .filter(
        (event) =>
          event.semester_id === activeSemester.id &&
          assessmentTypes.has(event.event_type)
      )
      .sort((a, b) => a.start_date.localeCompare(b.start_date));

    if (!todayIso) {
      return semesterAssessments.slice(0, 6);
    }

    const future = semesterAssessments.filter(
      (event) => event.end_date >= todayIso
    );
    return (future.length > 0 ? future : semesterAssessments).slice(0, 6);
  }, [data.calendarEvents, activeSemester.id, todayIso]);

  const importedSyllabusCount = useMemo(
    () =>
      offerings.filter((o) => o.subject.syllabus_status === "importada").length,
    [offerings]
  );

  const upcomingEvents = useMemo(() => {
    const semesterEvents = data.calendarEvents
      .filter((event) => event.semester_id === activeSemester.id)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));

    if (!todayIso) {
      return semesterEvents.slice(0, 6);
    }

    const future = semesterEvents.filter((event) => event.end_date >= todayIso);
    return (future.length > 0 ? future : semesterEvents).slice(0, 6);
  }, [data.calendarEvents, activeSemester.id, todayIso]);

  const weeklySummary = useMemo(() => {
    return WEEKDAYS.map((day) => {
      const morning = offerings.filter(
        (o) =>
          o.subject.shift === "manha" &&
          o.link.weekly_schedule_json.some((slot) => slot.day === day)
      );
      const afternoon = offerings
        .flatMap((o) =>
          o.subject.shift === "tarde"
            ? o.link.weekly_schedule_json
                .filter((slot) => slot.day === day)
                .map((slot) => ({ offering: o, slot }))
            : []
        )
        .sort((a, b) => a.slot.start.localeCompare(b.slot.start));

      return { day, morning, afternoon };
    });
  }, [offerings]);

  const classSummaryStats = useMemo(() => {
    let resumidas = 0;
    let planejadas = 0;
    let assistidas = 0;

    for (const cls of data.classes) {
      if (cls.status === "resumida") resumidas += 1;
      else if (cls.status === "assistida") assistidas += 1;
      else planejadas += 1;
    }

    const total = data.classes.length;
    const pctResumidas = total > 0 ? Math.round((resumidas / total) * 100) : 0;

    return {
      total,
      resumidas,
      planejadas,
      assistidas,
      pctResumidas,
      notionNotesCount: data.notionNotes.length,
    };
  }, [data.classes, data.notionNotes.length]);

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* Cabeçalho e seletor de semestre */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-accent">
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            <span>UFCSPA · Medicina · Ano Letivo 2027</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {activeSemester.name}
          </h1>
          <p className="text-sm text-foreground-muted">
            Período letivo de{" "}
            <strong className="font-medium text-foreground">
              {formatDateRangePtBR(
                activeSemester.start_date,
                activeSemester.end_date
              )}
            </strong>{" "}
            ({activeSemester.school_days_count} dias letivos) · Exames de{" "}
            <strong className="font-medium text-foreground">
              {formatDateRangePtBR(
                activeSemester.exam_start_date,
                activeSemester.exam_end_date
              )}
            </strong>
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:items-end">
          <span className="text-xs font-medium text-foreground-muted">
            Semestre ativo
          </span>
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            {(["2027.1", "2027.2"] as SemesterCode[]).map((code) => {
              const selected = activeSemesterCode === code;
              return (
                <button
                  key={code}
                  id={`panel-semester-${code.replace(".", "-")}`}
                  type="button"
                  onClick={() => setActiveSemesterCode(code)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                    selected
                      ? "bg-accent text-white shadow-xs dark:text-slate-950"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {code === "2027.1" ? "2027/1 · 5º Sem" : "2027/2 · 6º Sem"}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Cards de resumo operacional */}
      <section
        aria-label="Indicadores do semestre"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {/* Contagem regressiva */}
        <article className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-xs sm:col-span-2 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{countdown.label}</span>
            </div>
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
              {countdown.badge}
            </span>
          </div>
          <div className="mt-4">
            <p className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {countdown.value}
            </p>
            <p className="mt-1.5 text-sm text-foreground-muted">
              {countdown.detail}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border/70 pt-3 text-xs text-foreground-muted">
            <Link
              href="/calendario"
              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            >
              Ver calendário completo de 2027
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </article>

        {/* Confirmadas vs Previstas */}
        <article className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              Matrícula
            </span>
            <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <p className="text-3xl font-semibold tracking-tight text-foreground">
              {stats.total}{" "}
              <span className="text-sm font-normal text-foreground-muted">
                disciplinas
              </span>
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-medium ${ENROLLMENT_STATUS_META.confirmada.badgeClass}`}
              >
                {stats.confirmadas} confirmadas
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-medium ${ENROLLMENT_STATUS_META.prevista.badgeClass}`}
              >
                {stats.previstas} previstas
              </span>
              {stats.aDefinir > 0 && (
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${ENROLLMENT_STATUS_META.a_definir.badgeClass}`}
                >
                  {stats.aDefinir} a definir
                </span>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-foreground-muted">
            Inclui {stats.anuais} disciplina anual (Farmacologia Clínica I)
          </p>
        </article>

        {/* Aulas resumidas vs. planejadas e revisões */}
        <article className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
              Aulas & Resumos
            </span>
            <Layers className="h-4 w-4 text-accent" aria-hidden="true" />
          </div>
          <div className="mt-3 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-foreground-muted">
                Resumidas vs. Planejadas
              </span>
              <span className="font-mono text-sm font-semibold text-foreground">
                <span className="text-accent">{classSummaryStats.resumidas}</span>
                <span className="mx-1 text-foreground-muted">/</span>
                <span>{classSummaryStats.planejadas}</span>
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${classSummaryStats.pctResumidas}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
                {classSummaryStats.resumidas} resumidas
              </span>
              <span className="rounded-md bg-surface-muted px-2 py-0.5 font-medium text-foreground-muted">
                {classSummaryStats.planejadas} planejadas
              </span>
              {classSummaryStats.assistidas > 0 && (
                <span className="rounded-md bg-sky-50 px-2 py-0.5 font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  {classSummaryStats.assistidas} assistidas
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between border-t border-border/60 pt-2">
              <span className="text-xs text-foreground-muted">
                Planos de ensino
              </span>
              <span
                className={`text-xs font-medium ${
                  importedSyllabusCount > 0
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-amber-700 dark:text-amber-300"
                }`}
              >
                {importedSyllabusCount}/{stats.total} importados
              </span>
            </div>
          </div>
          <Link
            href="/materias"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
          >
            Gerenciar aulas e resumos
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </article>
      </section>

      {/* Card compacto de status das integrações */}
      <IntegrationsStatusCard />

      {/* Próximas Provas e Trabalhos */}
      <section
        aria-labelledby="proximas-provas-heading"
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="proximas-provas-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Próximas Provas e Trabalhos
            </h2>
            <p className="text-xs text-foreground-muted">
              Avaliações, entregas e seminários importados dos planos de ensino
              em {activeSemesterCode.replace(".", "/")}
            </p>
          </div>
          <Link
            href="/calendario"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            Ver no calendário
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {upcomingAssessments.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-muted/35 p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Nenhuma prova ou trabalho cadastrado para{" "}
                {activeSemesterCode.replace(".", "/")} ainda
              </p>
              <p className="text-xs text-foreground-muted">
                Assim que você importar o Plano de Ensino de uma disciplina,
                suas provas, trabalhos e seminários aparecerão aqui com contagem
                regressiva e lembretes no Google Agenda.
              </p>
            </div>
            <Link
              href="/materias"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
            >
              Importar plano em Matérias
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {upcomingAssessments.map((event) => {
              const typeMeta = EVENT_TYPE_META[event.event_type];
              const linkedSubject = event.subject_id
                ? subjectById.get(event.subject_id)
                : undefined;
              const daysUntil = todayIso
                ? diffDaysFromToday(event.start_date, todayIso)
                : null;

              return (
                <article
                  key={event.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface-muted/35 p-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {daysUntil !== null && daysUntil >= 0 && (
                        <span className="rounded-md bg-surface px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground ring-1 ring-border">
                          {daysUntil === 0
                            ? "Hoje"
                            : daysUntil === 1
                              ? "Amanhã"
                              : `em ${daysUntil}d`}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold leading-snug text-foreground">
                      {event.title}
                    </h3>

                    <p className="font-mono text-xs text-foreground-muted">
                      {formatDateRangePtBR(event.start_date, event.end_date)}
                      {event.assessment_weight
                        ? ` · Peso: ${event.assessment_weight}`
                        : ""}
                    </p>
                  </div>

                  {linkedSubject && (
                    <Link
                      href={`/materias/${linkedSubject.id}`}
                      className="inline-flex items-center gap-1.5 self-start rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-foreground ring-1 ring-border transition-colors hover:border-accent hover:text-accent"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: linkedSubject.color }}
                      />
                      <span className="truncate">{linkedSubject.name}</span>
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Grade semanal resumida + Próximos eventos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Atalho para grade semanal */}
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs lg:col-span-7 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Resumo da Grade Semanal
              </h2>
              <p className="text-xs text-foreground-muted">
                Distribuição de segunda a sexta em{" "}
                {activeSemesterCode.replace(".", "/")}
              </p>
            </div>
            <Link
              id="dashboard-open-schedule"
              href="/materias"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Abrir Grade & Matérias
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
            {weeklySummary.map(({ day, morning, afternoon }) => (
              <div
                key={day}
                className="flex flex-col gap-2 rounded-xl border border-border/80 bg-surface-muted/40 p-3"
              >
                <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                    {WEEKDAY_SHORT[day]}
                  </span>
                  <span className="text-[11px] text-foreground-muted">
                    {morning.length + afternoon.length}
                  </span>
                </div>

                {/* Manhã */}
                <div className="space-y-1">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-foreground-muted">
                    Manhã
                  </span>
                  {morning.map((o) => (
                    <Link
                      key={o.link.id}
                      href={`/materias/${o.subject.id}`}
                      className="block rounded-lg bg-surface p-2 text-xs shadow-2xs ring-1 ring-border/70 transition-colors hover:ring-accent"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: o.subject.color }}
                        />
                        <span className="truncate font-medium text-foreground">
                          {o.subject.name}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-foreground-muted">
                        08:00–12:10
                      </p>
                    </Link>
                  ))}
                </div>

                {/* Tarde */}
                <div className="space-y-1 pt-1">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-foreground-muted">
                    Tarde
                  </span>
                  {afternoon.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border/80 px-2 py-2 text-center text-[11px] text-foreground-muted">
                      Livre
                    </p>
                  ) : (
                    afternoon.map(({ offering, slot }) => (
                      <Link
                        key={`${offering.link.id}-${slot.start}`}
                        href={`/materias/${offering.subject.id}`}
                        className="block rounded-lg bg-surface p-2 text-xs shadow-2xs ring-1 ring-border/70 transition-colors hover:ring-accent"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: offering.subject.color }}
                          />
                          <span className="truncate font-medium text-foreground">
                            {offering.subject.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] text-foreground-muted">
                            {slot.start}–{slot.end}
                          </span>
                          {offering.subject.periodicity === "anual" && (
                            <span className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Anual
                            </span>
                          )}
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Lista compacta de disciplinas da tarde */}
          <div className="rounded-xl bg-surface-muted/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Disciplinas em {activeSemesterCode.replace(".", "/")}</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {offerings.map((item) => (
                <Link
                  key={item.link.id}
                  href={`/materias/${item.subject.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs transition-colors hover:border-accent"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: item.subject.color }}
                  />
                  <span className="font-medium text-foreground">
                    {item.subject.name}
                  </span>
                  <span className="hidden text-foreground-muted sm:inline">
                    · {formatScheduleSlots(item.link.weekly_schedule_json)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Próximos eventos importantes */}
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs lg:col-span-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Próximos Eventos
              </h2>
              <p className="text-xs text-foreground-muted">
                Calendário institucional UFCSPA ·{" "}
                {activeSemesterCode.replace(".", "/")}
              </p>
            </div>
            <Link
              id="dashboard-open-calendar"
              href="/calendario"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              Ver todos
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ol className="divide-y divide-border/80">
            {upcomingEvents.map((event) => {
              const typeMeta = EVENT_TYPE_META[event.event_type];
              const daysUntil = todayIso
                ? diffDaysFromToday(event.start_date, todayIso)
                : null;

              return (
                <li
                  key={event.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span className="font-mono text-xs text-foreground-muted">
                        {formatDateRangePtBR(event.start_date, event.end_date)}
                      </span>
                    </div>
                    <p className="text-sm font-medium leading-snug text-foreground">
                      {event.title}
                    </p>
                  </div>
                  {daysUntil !== null && daysUntil >= 0 && (
                    <span className="shrink-0 rounded-md bg-surface-muted px-2 py-1 font-mono text-[11px] font-medium text-foreground-muted">
                      {daysUntil === 0
                        ? "Hoje"
                        : daysUntil === 1
                          ? "Amanhã"
                          : `em ${daysUntil}d`}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          <Link
            href="/calendario"
            className="mt-auto inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted/60 px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <CalendarDays className="h-4 w-4 text-accent" aria-hidden="true" />
            Gerenciar calendário e sincronizar Google Agenda
          </Link>
        </section>
      </div>
    </div>
  );
}
