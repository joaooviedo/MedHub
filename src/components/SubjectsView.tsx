"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarRange,
  ChevronRight,
  Clock,
  LayoutGrid,
  Repeat,
  RotateCcw,
  Sun,
  Sunset,
} from "lucide-react";
import { useMedHub } from "@/lib/medhub-store";
import {
  ENROLLMENT_STATUS_META,
  formatScheduleSlots,
  WEEKDAY_FULL,
  WEEKDAY_SHORT,
} from "@/lib/mock-data";
import type {
  EnrollmentStatus,
  SemesterCode,
  SubjectOffering,
  WeeklyScheduleSlot,
} from "@/lib/types";

const WEEKDAYS: Array<WeeklyScheduleSlot["day"]> = [1, 2, 3, 4, 5];
const STATUS_OPTIONS: EnrollmentStatus[] = [
  "confirmada",
  "prevista",
  "a_definir",
];

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function slotsOverlap(a: WeeklyScheduleSlot, b: WeeklyScheduleSlot): boolean {
  if (a.day !== b.day) return false;
  return (
    timeToMinutes(a.start) < timeToMinutes(b.end) &&
    timeToMinutes(b.start) < timeToMinutes(a.end)
  );
}

export function SubjectsView() {
  const {
    activeSemester,
    activeSemesterCode,
    setActiveSemesterCode,
    getOfferingsForSemester,
    getSubjectLinks,
    moveSubjectToSemester,
    updateEnrollmentStatus,
    storageMode,
    resetLocalState,
  } = useMedHub();

  const [viewMode, setViewMode] = useState<"ambos" | "grade" | "cards">(
    "ambos"
  );
  const [shiftFilter, setShiftFilter] = useState<"todos" | "manha" | "tarde">(
    "todos"
  );
  const [toast, setToast] = useState<{
    message: string;
    targetSemester?: SemesterCode;
  } | null>(null);

  const offerings = useMemo(
    () => getOfferingsForSemester(activeSemesterCode),
    [getOfferingsForSemester, activeSemesterCode]
  );

  const filteredOfferings = useMemo(() => {
    if (shiftFilter === "todos") return offerings;
    return offerings.filter((o) => o.subject.shift === shiftFilter);
  }, [offerings, shiftFilter]);

  const morningOfferings = useMemo(
    () => filteredOfferings.filter((o) => o.subject.shift === "manha"),
    [filteredOfferings]
  );
  const afternoonOfferings = useMemo(
    () => filteredOfferings.filter((o) => o.subject.shift === "tarde"),
    [filteredOfferings]
  );

  const counts = useMemo(() => {
    let confirmada = 0;
    let prevista = 0;
    let a_definir = 0;
    for (const o of offerings) {
      if (o.link.enrollment_status === "confirmada") confirmada += 1;
      else if (o.link.enrollment_status === "prevista") prevista += 1;
      else a_definir += 1;
    }
    return { total: offerings.length, confirmada, prevista, a_definir };
  }, [offerings]);

  // Monta a grade semanal (Seg–Sex) com detecção automática de conflitos na tarde
  const scheduleGrid = useMemo(() => {
    return WEEKDAYS.map((day) => {
      const morningItems = offerings.filter(
        (o) =>
          o.subject.shift === "manha" &&
          o.link.weekly_schedule_json.some((slot) => slot.day === day)
      );

      const afternoonEntries = offerings
        .flatMap((o) =>
          o.subject.shift === "tarde"
            ? o.link.weekly_schedule_json
                .filter((slot) => slot.day === day)
                .map((slot) => ({ offering: o, slot }))
            : []
        )
        .sort((a, b) => a.slot.start.localeCompare(b.slot.start));

      const conflictIds = new Set<string>();
      for (let i = 0; i < afternoonEntries.length; i += 1) {
        for (let j = i + 1; j < afternoonEntries.length; j += 1) {
          if (slotsOverlap(afternoonEntries[i].slot, afternoonEntries[j].slot)) {
            conflictIds.add(afternoonEntries[i].offering.link.id);
            conflictIds.add(afternoonEntries[j].offering.link.id);
          }
        }
      }

      return {
        day,
        morningItems,
        afternoonEntries,
        conflictIds,
      };
    });
  }, [offerings]);

  const otherSemesterCode: SemesterCode =
    activeSemesterCode === "2027.1" ? "2027.2" : "2027.1";

  const handleMove = async (offering: SubjectOffering) => {
    await moveSubjectToSemester(offering.subject.id, otherSemesterCode);
    setToast({
      message: `${offering.subject.name} movida para ${otherSemesterCode.replace(".", "/")}.`,
      targetSemester: otherSemesterCode,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho da página */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            Grade & Disciplinas · {activeSemester.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Grade Horária e Matérias
          </h1>
          <p className="text-sm text-foreground-muted">
            Ajuste disciplinas semestrais da tarde entre{" "}
            <strong className="font-medium text-foreground">2027/1</strong> e{" "}
            <strong className="font-medium text-foreground">2027/2</strong> e
            atualize o status assim que sair o resultado da matrícula.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-1">
            {(
              [
                { id: "ambos", label: "Tudo", icon: LayoutGrid },
                { id: "grade", label: "Grade", icon: CalendarRange },
                { id: "cards", label: "Cards", icon: Clock },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`view-mode-${id}`}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === id
                    ? "bg-surface text-accent shadow-xs"
                    : "text-foreground-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {storageMode === "local" && (
            <button
              id="reset-local-schedule"
              type="button"
              onClick={() => {
                resetLocalState();
                setToast({
                  message: "Grade restaurada para o planejamento padrão de 2027.",
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              title="Restaurar grade padrão de 2027"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Restaurar padrão</span>
            </button>
          )}
        </div>
      </section>

      {/* Banner de resumo + feedback de movimentação */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg bg-surface px-3 py-1.5 font-semibold text-foreground ring-1 ring-border">
            {counts.total} matérias em {activeSemesterCode.replace(".", "/")}
          </span>
          <span
            className={`rounded-lg px-2.5 py-1.5 font-medium ${ENROLLMENT_STATUS_META.confirmada.badgeClass}`}
          >
            {counts.confirmada} confirmadas
          </span>
          <span
            className={`rounded-lg px-2.5 py-1.5 font-medium ${ENROLLMENT_STATUS_META.prevista.badgeClass}`}
          >
            {counts.prevista} previstas
          </span>
          <span
            className={`rounded-lg px-2.5 py-1.5 font-medium ${ENROLLMENT_STATUS_META.a_definir.badgeClass}`}
          >
            {counts.a_definir} a definir
          </span>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-surface p-0.5 text-xs">
          {(
            [
              { key: "todos", label: "Todos turnos" },
              { key: "manha", label: "Manhã" },
              { key: "tarde", label: "Tarde" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setShiftFilter(item.key)}
              className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                shiftFilter === item.key
                  ? "bg-accent-soft text-accent"
                  : "text-foreground-muted hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-accent-strong dark:text-accent"
        >
          <span>{toast.message}</span>
          <div className="flex items-center gap-2">
            {toast.targetSemester && (
              <button
                type="button"
                onClick={() => {
                  setActiveSemesterCode(toast.targetSemester!);
                  setToast(null);
                }}
                className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white hover:bg-accent-strong dark:text-slate-950"
              >
                Ir para {toast.targetSemester.replace(".", "/")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* GRADE HORÁRIA SEMANAL (Seg–Sex, Manhã/Tarde) */}
      {(viewMode === "ambos" || viewMode === "grade") && (
        <section
          aria-labelledby="grade-semanal-heading"
          className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="grade-semanal-heading"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                Grade Horária Semanal ({activeSemesterCode.replace(".", "/")})
              </h2>
              <p className="text-xs text-foreground-muted">
                Disciplinas anuais exibem automaticamente o horário do semestre
                selecionado (Farmacologia Clínica I: Qui em 2027/1, Ter em
                2027/2).
              </p>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[680px] grid-cols-5 gap-3">
              {scheduleGrid.map(
                ({ day, morningItems, afternoonEntries, conflictIds }) => (
                  <div
                    key={day}
                    className="flex flex-col rounded-xl border border-border bg-surface-muted/35"
                  >
                    <div className="border-b border-border bg-surface-muted/70 px-3 py-2.5 text-center">
                      <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
                        {WEEKDAY_SHORT[day]}
                      </span>
                      <span className="ml-1 hidden text-[11px] text-foreground-muted xl:inline">
                        · {WEEKDAY_FULL[day].split("-")[0]}
                      </span>
                    </div>

                    {/* Bloco Manhã */}
                    <div className="border-b border-border/70 p-2.5">
                      <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-foreground-muted">
                        <Sun className="h-3 w-3 text-amber-500" aria-hidden="true" />
                        <span>Manhã</span>
                      </div>
                      <div className="space-y-1.5">
                        {morningItems.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-border px-2 py-3 text-center text-[11px] text-foreground-muted">
                            Sem aula
                          </div>
                        ) : (
                          morningItems.map((o) => (
                            <Link
                              key={o.link.id}
                              href={`/materias/${o.subject.id}`}
                              className="block rounded-lg border border-border/80 bg-surface p-2.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-accent"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono text-[10px] font-semibold text-foreground-muted">
                                  {o.subject.code}
                                </span>
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: o.subject.color }}
                                />
                              </div>
                              <p className="mt-1 text-xs font-semibold leading-snug text-foreground">
                                {o.subject.name}
                              </p>
                              <p className="mt-1 font-mono text-[11px] text-foreground-muted">
                                08:00–12:10
                              </p>
                            </Link>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Bloco Tarde */}
                    <div className="flex-1 p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-foreground-muted">
                          <Sunset
                            className="h-3 w-3 text-orange-500"
                            aria-hidden="true"
                          />
                          <span>Tarde</span>
                        </div>
                        {conflictIds.size > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Conflito
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        {afternoonEntries.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-border px-2 py-5 text-center text-[11px] text-foreground-muted">
                            Tarde livre
                          </div>
                        ) : (
                          afternoonEntries.map(({ offering, slot }) => {
                            const hasConflict = conflictIds.has(offering.link.id);
                            const statusMeta =
                              ENROLLMENT_STATUS_META[
                                offering.link.enrollment_status
                              ];

                            return (
                              <Link
                                key={`${offering.link.id}-${slot.start}`}
                                href={`/materias/${offering.subject.id}`}
                                className={`block rounded-lg border bg-surface p-2.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-accent ${
                                  hasConflict
                                    ? "border-rose-400 ring-1 ring-rose-300 dark:border-rose-700 dark:ring-rose-800"
                                    : "border-border/80"
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-mono text-[10px] font-semibold text-foreground-muted">
                                    {slot.start}–{slot.end}
                                  </span>
                                  {offering.subject.periodicity === "anual" && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                      <Repeat className="h-2.5 w-2.5" />
                                      Anual
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex items-start gap-1.5">
                                  <span
                                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor: offering.subject.color,
                                    }}
                                  />
                                  <p className="text-xs font-semibold leading-snug text-foreground">
                                    {offering.subject.name}
                                  </p>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                                  <span className="text-[10px] text-foreground-muted">
                                    {offering.link.class_group}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                                  >
                                    {statusMeta.shortLabel}
                                  </span>
                                </div>
                              </Link>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </section>
      )}

      {/* CARDS DAS DISCIPLINAS */}
      {(viewMode === "ambos" || viewMode === "cards") && (
        <section aria-labelledby="cards-disciplinas-heading" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="cards-disciplinas-heading"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                Disciplinas de {activeSemesterCode.replace(".", "/")}
              </h2>
              <p className="text-xs text-foreground-muted">
                Clique no título para abrir aulas, plano de ensino e revisões.
                Use os controles rápidos nos cards da tarde para ajustar a
                matrícula.
              </p>
            </div>
          </div>

          {morningOfferings.length > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
                Turno da Manhã ({morningOfferings.length})
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {morningOfferings.map((offering) => (
                  <SubjectCard
                    key={offering.link.id}
                    offering={offering}
                    otherSemesterCode={otherSemesterCode}
                    allLinks={getSubjectLinks(offering.subject.id)}
                    onMove={handleMove}
                    onStatusChange={updateEnrollmentStatus}
                  />
                ))}
              </div>
            </div>
          )}

          {afternoonOfferings.length > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                <Sunset className="h-4 w-4 text-orange-500" aria-hidden="true" />
                Turno da Tarde ({afternoonOfferings.length})
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {afternoonOfferings.map((offering) => (
                  <SubjectCard
                    key={offering.link.id}
                    offering={offering}
                    otherSemesterCode={otherSemesterCode}
                    allLinks={getSubjectLinks(offering.subject.id)}
                    onMove={handleMove}
                    onStatusChange={updateEnrollmentStatus}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

interface SubjectCardProps {
  offering: SubjectOffering;
  otherSemesterCode: SemesterCode;
  allLinks: Array<{
    link: SubjectOffering["link"];
    semester: { code: SemesterCode; name: string };
  }>;
  onMove: (offering: SubjectOffering) => Promise<void>;
  onStatusChange: (
    subjectSemesterId: string,
    status: EnrollmentStatus
  ) => Promise<void>;
}

function SubjectCard({
  offering,
  otherSemesterCode,
  allLinks,
  onMove,
  onStatusChange,
}: SubjectCardProps) {
  const { subject, link } = offering;
  const isAnnual = subject.periodicity === "anual";
  const canMoveSemester = subject.shift === "tarde" && !isAnnual;
  const statusMeta = ENROLLMENT_STATUS_META[link.enrollment_status];

  const otherSemesterLink = isAnnual
    ? allLinks.find((item) => item.semester.code !== offering.semesterCode)
    : undefined;

  return (
    <article
      id={`subject-card-${subject.code.toLowerCase()}`}
      className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-xs transition-shadow hover:shadow-sm"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: subject.color }}
              aria-hidden="true"
            />
            <span className="font-mono text-xs font-semibold text-foreground-muted">
              {subject.code}
            </span>
            <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground-muted">
              {subject.department}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {isAnnual && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800/70">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                Anual
              </span>
            )}
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>

        <Link
          href={`/materias/${subject.id}`}
          className="group mt-3 flex items-start justify-between gap-2"
        >
          <h3 className="text-base font-semibold leading-snug text-foreground transition-colors group-hover:text-accent">
            {subject.name}
          </h3>
          <ChevronRight
            className="mt-0.5 h-4 w-4 shrink-0 text-foreground-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
            aria-hidden="true"
          />
        </Link>

        <dl className="mt-3 space-y-1.5 text-xs text-foreground-muted">
          <div className="flex items-center justify-between gap-2">
            <dt>Horário ({offering.semesterCode.replace(".", "/")})</dt>
            <dd className="font-mono font-medium text-foreground">
              {formatScheduleSlots(link.weekly_schedule_json)}
            </dd>
          </div>
          {otherSemesterLink && (
            <div className="flex items-center justify-between gap-2">
              <dt>
                Horário ({otherSemesterLink.semester.code.replace(".", "/")})
              </dt>
              <dd className="font-mono text-foreground-muted">
                {formatScheduleSlots(otherSemesterLink.link.weekly_schedule_json)}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <dt>Turma</dt>
            <dd className="font-medium text-foreground">{link.class_group}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt>Plano de Ensino</dt>
            <dd className="text-amber-700 dark:text-amber-300">
              {subject.syllabus_status === "importada"
                ? "Importado"
                : "Pendente"}
            </dd>
          </div>
        </dl>

        {subject.notes && (
          <p className="mt-3 rounded-lg bg-surface-muted/60 px-2.5 py-2 text-[11px] leading-relaxed text-foreground-muted">
            {subject.notes}
          </p>
        )}
      </div>

      {/* Controles rápidos de matrícula */}
      <div className="mt-4 space-y-2.5 border-t border-border/80 pt-3.5">
        {subject.shift === "tarde" ? (
          <>
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-foreground-muted">
                Status da matrícula
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-muted p-1">
                {STATUS_OPTIONS.map((status) => {
                  const active = link.enrollment_status === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => void onStatusChange(link.id, status)}
                      aria-pressed={active}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all ${
                        active
                          ? "bg-surface text-foreground shadow-xs ring-1 ring-border"
                          : "text-foreground-muted hover:text-foreground"
                      }`}
                    >
                      {ENROLLMENT_STATUS_META[status].shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {canMoveSemester ? (
              <button
                id={`move-subject-${subject.code.toLowerCase()}`}
                type="button"
                onClick={() => void onMove(offering)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Mover para {otherSemesterCode.replace(".", "/")}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <span>Presente em 2027/1 e 2027/2</span>
                <Link
                  href={`/materias/${subject.id}`}
                  className="font-semibold underline underline-offset-2"
                >
                  Detalhes
                </Link>
              </div>
            )}
          </>
        ) : (
          <Link
            href={`/materias/${subject.id}`}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted/50 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
          >
            Abrir disciplina
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}
