"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BookMarked,
  BookOpenText,
  Brain,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FilePlus2,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { NotionSummaryDrawer } from "@/components/NotionSummaryDrawer";
import { NotionTemplateModal } from "@/components/NotionTemplateModal";
import { SyllabusImporterModal } from "@/components/SyllabusImporterModal";
import { useMedHub } from "@/lib/medhub-store";
import {
  CLASS_STATUS_LABELS,
  CLASS_TYPE_LABELS,
  ENROLLMENT_STATUS_META,
  EVENT_TYPE_META,
  formatDateRangePtBR,
  formatScheduleSlots,
  MASTERY_STATUS_META,
  WEEKDAY_FULL,
} from "@/lib/mock-data";
import type {
  ClassSession,
  ClassStatus,
  ClassType,
  EnrollmentStatus,
  MasteryStatus,
  NotionNote,
  SyllabusTopic,
  SyncClassNotionResponse,
  WeeklyScheduleSlot,
} from "@/lib/types";

type ActiveTab = "aulas" | "plano" | "revisoes";

const CLASS_STATUS_ORDER: ClassStatus[] = ["planejada", "assistida", "resumida"];
const MASTERY_ORDER: MasteryStatus[] = [
  "nao_iniciado",
  "em_estudo",
  "revisao",
  "dominado",
];
const ENROLLMENT_OPTIONS: EnrollmentStatus[] = [
  "confirmada",
  "prevista",
  "a_definir",
];
const WEEKDAY_OPTIONS: Array<WeeklyScheduleSlot["day"]> = [1, 2, 3, 4, 5, 6];

function buildOrderedTopicRows(
  topics: SyllabusTopic[]
): Array<{ topic: SyllabusTopic; depth: number }> {
  const byParent = new Map<string | null, SyllabusTopic[]>();
  const idSet = new Set(topics.map((t) => t.id));

  for (const t of topics) {
    const parentKey = t.parent_id && idSet.has(t.parent_id) ? t.parent_id : null;
    const list = byParent.get(parentKey) ?? [];
    list.push(t);
    byParent.set(parentKey, list);
  }

  for (const list of byParent.values()) {
    list.sort((a, b) => a.sort_order - b.sort_order);
  }

  const ordered: Array<{ topic: SyllabusTopic; depth: number }> = [];
  const visited = new Set<string>();

  function walk(parentId: string | null, depth: number) {
    for (const item of byParent.get(parentId) ?? []) {
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      ordered.push({ topic: item, depth });
      walk(item.id, Math.min(depth + 1, 3));
    }
  }

  walk(null, 0);
  return ordered;
}

function formatDateTimePtBR(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function SubjectDetailView({ subjectId }: { subjectId: string }) {
  const {
    data,
    getSubjectById,
    getSubjectLinks,
    updateEnrollmentStatus,
    updateSubjectSemesterSchedule,
    addClassSession,
    updateClassStatus,
    deleteClassSession,
    updateTopicMastery,
    upsertNotionNote,
    refreshData,
  } = useMedHub();

  const subject = getSubjectById(subjectId);
  const links = useMemo(
    () => (subject ? getSubjectLinks(subject.id) : []),
    [getSubjectLinks, subject]
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>("aulas");
  const [importerOpen, setImporterOpen] = useState(false);

  // Estado da integração com Notion por aula
  const [templateModalClass, setTemplateModalClass] =
    useState<ClassSession | null>(null);
  const [summaryDrawerClassId, setSummaryDrawerClassId] = useState<
    string | null
  >(null);
  const [syncingClassId, setSyncingClassId] = useState<string | null>(null);
  const [notionFeedbackByClass, setNotionFeedbackByClass] = useState<
    Record<
      string,
      { type: "success" | "neutral" | "error"; message: string } | undefined
    >
  >({});

  // Edição inline de horário por semestre vinculado
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [draftSlots, setDraftSlots] = useState<WeeklyScheduleSlot[]>([]);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const startEditingSchedule = (
    linkId: string,
    currentSlots: WeeklyScheduleSlot[]
  ) => {
    setEditingLinkId(linkId);
    setScheduleError(null);
    setDraftSlots(
      currentSlots.length > 0
        ? currentSlots.map((slot) => ({ ...slot }))
        : [{ day: 1, start: "14:10", end: "15:50" }]
    );
  };

  const cancelEditingSchedule = () => {
    setEditingLinkId(null);
    setDraftSlots([]);
    setScheduleError(null);
  };

  const updateDraftSlot = (
    index: number,
    patch: Partial<WeeklyScheduleSlot>
  ) => {
    setDraftSlots((prev) =>
      prev.map((slot, i) => (i === index ? { ...slot, ...patch } : slot))
    );
  };

  const addDraftSlot = () => {
    setDraftSlots((prev) => [...prev, { day: 3, start: "14:10", end: "15:50" }]);
  };

  const removeDraftSlot = (index: number) => {
    setDraftSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const saveSchedule = async (linkId: string) => {
    setScheduleError(null);
    if (draftSlots.length === 0) {
      setScheduleError("Informe pelo menos um horário semanal.");
      return;
    }

    for (const slot of draftSlots) {
      if (!slot.start || !slot.end) {
        setScheduleError("Preencha início e fim para todos os horários.");
        return;
      }
      if (slot.start >= slot.end) {
        setScheduleError(
          `Horário inválido em ${WEEKDAY_FULL[slot.day]}: o término deve ser maior que o início.`
        );
        return;
      }
    }

    setSavingSchedule(true);
    try {
      await updateSubjectSemesterSchedule(linkId, draftSlots);
      setEditingLinkId(null);
      setDraftSlots([]);
    } finally {
      setSavingSchedule(false);
    }
  };

  // Formulário de cadastro de aula
  const [title, setTitle] = useState("");
  const [dateInput, setDateInput] = useState("2027-02-22");
  const [timeInput, setTimeInput] = useState("14:10");
  const [durationMinutes, setDurationMinutes] = useState("100");
  const [classType, setClassType] = useState<ClassType>("teorica");
  const [status, setStatus] = useState<ClassStatus>("planejada");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const subjectClasses = useMemo(
    () =>
      data.classes
        .filter((c) => c.subject_id === subjectId)
        .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at)),
    [data.classes, subjectId]
  );

  const subjectTopics = useMemo(
    () =>
      data.syllabusTopics
        .filter((t) => t.subject_id === subjectId)
        .sort((a, b) => a.sort_order - b.sort_order),
    [data.syllabusTopics, subjectId]
  );

  const orderedTopics = useMemo(
    () => buildOrderedTopicRows(subjectTopics),
    [subjectTopics]
  );

  const subjectAssessments = useMemo(
    () =>
      data.calendarEvents
        .filter((e) => e.subject_id === subjectId)
        .sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [data.calendarEvents, subjectId]
  );

  const subjectReviews = useMemo(
    () =>
      data.reviewItems
        .filter((r) => r.subject_id === subjectId)
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [data.reviewItems, subjectId]
  );

  const notionNoteByClassId = useMemo(() => {
    const map = new Map<string, NotionNote>();
    for (const note of data.notionNotes) {
      if (note.class_id && !map.has(note.class_id)) {
        map.set(note.class_id, note);
      }
    }
    return map;
  }, [data.notionNotes]);

  const summaryDrawerClass = useMemo(
    () =>
      summaryDrawerClassId
        ? subjectClasses.find((c) => c.id === summaryDrawerClassId) ?? null
        : null,
    [subjectClasses, summaryDrawerClassId]
  );

  const summaryDrawerNote = summaryDrawerClassId
    ? notionNoteByClassId.get(summaryDrawerClassId) ?? null
    : null;

  const handleSyncNotion = async (classId: string) => {
    setSyncingClassId(classId);
    setNotionFeedbackByClass((prev) => ({ ...prev, [classId]: undefined }));

    try {
      const response = await fetch(`/api/classes/${classId}/notion/sync`, {
        method: "POST",
      });
      const payload = (await response.json()) as SyncClassNotionResponse;

      if (!response.ok || !payload.ok || !payload.note) {
        setNotionFeedbackByClass((prev) => ({
          ...prev,
          [classId]: {
            type: "error",
            message:
              payload.error ?? "Não foi possível sincronizar com o Notion.",
          },
        }));
        return;
      }

      upsertNotionNote(payload.note, payload.classStatus);

      if (payload.changed && payload.updatedClassStatus) {
        setNotionFeedbackByClass((prev) => ({
          ...prev,
          [classId]: {
            type: "success",
            message: "Resumo atualizado · Aula marcada como Resumida.",
          },
        }));
      } else if (payload.changed) {
        setNotionFeedbackByClass((prev) => ({
          ...prev,
          [classId]: {
            type: "success",
            message: "Resumo atualizado do Notion.",
          },
        }));
      } else if (payload.updatedClassStatus) {
        setNotionFeedbackByClass((prev) => ({
          ...prev,
          [classId]: {
            type: "success",
            message: "Sem novas alterações · Aula marcada como Resumida.",
          },
        }));
      } else {
        setNotionFeedbackByClass((prev) => ({
          ...prev,
          [classId]: {
            type: "neutral",
            message: "Sem alterações desde a última sincronização.",
          },
        }));
      }
    } catch {
      setNotionFeedbackByClass((prev) => ({
        ...prev,
        [classId]: {
          type: "error",
          message: "Falha de rede ao sincronizar com o Notion.",
        },
      }));
    } finally {
      setSyncingClassId(null);
    }
  };

  if (!subject) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-8">
        <h1 className="text-xl font-semibold text-foreground">
          Disciplina não encontrada
        </h1>
        <p className="text-sm text-foreground-muted">
          Não localizamos uma disciplina com o identificador informado.
        </p>
        <Link
          href="/materias"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-strong dark:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para Grade & Matérias
        </Link>
      </div>
    );
  }

  const isAnnual = subject.periodicity === "anual";

  const handleAddClass = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError("Informe o título ou tema da aula.");
      return;
    }

    const parsedDuration = Number(durationMinutes);
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setFormError("Informe uma duração válida em minutos.");
      return;
    }

    const scheduledAt = new Date(`${dateInput}T${timeInput}:00`).toISOString();

    setSubmitting(true);
    try {
      await addClassSession({
        subjectId: subject.id,
        title: title.trim(),
        scheduledAt,
        durationMinutes: parsedDuration,
        classType,
        status,
      });
      setTitle("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/materias"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted transition-colors hover:text-accent"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para Grade & Matérias
        </Link>
      </div>

      {/* Cabeçalho da disciplina */}
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full"
                style={{ backgroundColor: subject.color }}
                aria-hidden="true"
              />
              <span className="font-mono text-xs font-semibold text-foreground-muted">
                {subject.code}
              </span>
              <span className="rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-foreground-muted">
                {subject.department}
              </span>
              <span className="rounded-md bg-surface-muted px-2 py-0.5 text-xs font-medium text-foreground-muted">
                {subject.shift === "manha" ? "Turno da Manhã" : "Turno da Tarde"}
              </span>
              {isAnnual && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800/70">
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  Anual
                </span>
              )}
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {subject.name}
            </h1>

            {subject.notes && (
              <p className="max-w-2xl text-sm text-foreground-muted">
                {subject.notes}
              </p>
            )}

            {isAnnual && (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Histórico unificado: aulas, temas do plano de ensino, anotações
                do Notion e revisões FSRS permanecem integrados ao longo de
                2027/1 e 2027/2.
              </p>
            )}
          </div>
        </div>

        {/* Vínculos por semestre */}
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {links.map(({ link, semester }) => {
            const statusMeta = ENROLLMENT_STATUS_META[link.enrollment_status];
            const isEditing = editingLinkId === link.id;
            const semSlug = semester.code.replace(".", "-");

            return (
              <div
                key={link.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface-muted/45 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-accent">
                      {semester.name}
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {formatScheduleSlots(link.weekly_schedule_json)}
                    </p>
                    <p className="mt-0.5 text-xs text-foreground-muted">
                      Turma: {link.class_group}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    {!isEditing && (
                      <button
                        id={`edit-schedule-${semSlug}`}
                        type="button"
                        onClick={() =>
                          startEditingSchedule(
                            link.id,
                            link.weekly_schedule_json
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Editar horário
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">
                        Horário semanal ({semester.code.replace(".", "/")})
                      </span>
                      <button
                        type="button"
                        onClick={addDraftSlot}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Adicionar dia
                      </button>
                    </div>

                    <div className="space-y-2">
                      {draftSlots.map((slot, idx) => (
                        <div
                          key={`${link.id}-slot-${idx}`}
                          className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center"
                        >
                          <select
                            aria-label={`Dia da semana ${idx + 1}`}
                            value={slot.day}
                            onChange={(e) =>
                              updateDraftSlot(idx, {
                                day: Number(
                                  e.target.value
                                ) as WeeklyScheduleSlot["day"],
                              })
                            }
                            className="rounded-lg border border-border bg-surface-muted/40 px-2.5 py-1.5 text-xs font-medium text-foreground focus:border-accent focus:outline-none"
                          >
                            {WEEKDAY_OPTIONS.map((d) => (
                              <option key={d} value={d}>
                                {WEEKDAY_FULL[d]}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="time"
                              aria-label={`Início ${idx + 1}`}
                              value={slot.start}
                              onChange={(e) =>
                                updateDraftSlot(idx, { start: e.target.value })
                              }
                              className="w-full rounded-lg border border-border bg-surface-muted/40 px-2 py-1.5 font-mono text-xs text-foreground focus:border-accent focus:outline-none sm:w-28"
                            />
                            <span className="text-xs text-foreground-muted">
                              às
                            </span>
                            <input
                              type="time"
                              aria-label={`Fim ${idx + 1}`}
                              value={slot.end}
                              onChange={(e) =>
                                updateDraftSlot(idx, { end: e.target.value })
                              }
                              className="w-full rounded-lg border border-border bg-surface-muted/40 px-2 py-1.5 font-mono text-xs text-foreground focus:border-accent focus:outline-none sm:w-28"
                            />
                          </div>

                          {draftSlots.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDraftSlot(idx)}
                              aria-label={`Remover horário ${idx + 1}`}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-foreground-muted transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {scheduleError && (
                      <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {scheduleError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={cancelEditingSchedule}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Cancelar
                      </button>
                      <button
                        id={`save-schedule-${semSlug}`}
                        type="button"
                        disabled={savingSchedule}
                        onClick={() => void saveSchedule(link.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-60 dark:text-slate-950"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {savingSchedule ? "Salvando…" : "Salvar horário"}
                      </button>
                    </div>
                  </div>
                )}

                {subject.shift === "tarde" && (
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-surface p-1 ring-1 ring-border">
                    {ENROLLMENT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => void updateEnrollmentStatus(link.id, opt)}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                          link.enrollment_status === opt
                            ? "bg-accent text-white dark:text-slate-950"
                            : "text-foreground-muted hover:text-foreground"
                        }`}
                      >
                        {ENROLLMENT_STATUS_META[opt].shortLabel}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Abas: Aulas | Temas do Plano de Ensino | Revisões */}
      <section className="rounded-2xl border border-border bg-surface shadow-xs">
        <div
          role="tablist"
          aria-label="Seções da disciplina"
          className="flex flex-wrap gap-1 border-b border-border px-4 pt-3 sm:px-6"
        >
          {(
            [
              {
                id: "aulas",
                label: "Aulas",
                count: subjectClasses.length,
                icon: CalendarClock,
              },
              {
                id: "plano",
                label: "Temas do Plano de Ensino",
                count: subjectTopics.length,
                icon: BookMarked,
              },
              {
                id: "revisoes",
                label: "Revisões",
                count: subjectReviews.length,
                icon: Brain,
              },
            ] as const
          ).map(({ id, label, count, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                id={`subject-tab-${id}`}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-3 text-sm font-semibold transition-colors ${
                  active
                    ? "border-accent text-accent"
                    : "border-transparent text-foreground-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                <span className="rounded-full bg-surface-muted px-2 py-0.5 font-mono text-xs text-foreground-muted">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6">
          {/* ABA AULAS */}
          {activeTab === "aulas" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleAddClass}
                className="flex flex-col gap-4 rounded-xl border border-border bg-surface-muted/40 p-4 lg:col-span-5"
              >
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Cadastrar aula
                  </h2>
                  <p className="mt-0.5 text-xs text-foreground-muted">
                    Registre encontros teóricos, práticos, ambulatórios ou
                    seminários desta disciplina.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="class-title"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Título / Tema da aula
                  </label>
                  <input
                    id="class-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Semiologia cardiovascular e insuficiência cardíaca"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-foreground-muted/70 focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="class-date"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Data
                    </label>
                    <input
                      id="class-date"
                      type="date"
                      value={dateInput}
                      onChange={(e) => setDateInput(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="class-time"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Horário
                    </label>
                    <input
                      id="class-time"
                      type="time"
                      value={timeInput}
                      onChange={(e) => setTimeInput(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="class-type"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Tipo
                    </label>
                    <select
                      id="class-type"
                      value={classType}
                      onChange={(e) =>
                        setClassType(e.target.value as ClassType)
                      }
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                    >
                      {(Object.keys(CLASS_TYPE_LABELS) as ClassType[]).map(
                        (type) => (
                          <option key={type} value={type}>
                            {CLASS_TYPE_LABELS[type]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="class-duration"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Duração (min)
                    </label>
                    <input
                      id="class-duration"
                      type="number"
                      min={15}
                      max={480}
                      step={5}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="class-status"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Status inicial
                  </label>
                  <select
                    id="class-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ClassStatus)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                  >
                    {CLASS_STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {CLASS_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                {formError && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    {formError}
                  </p>
                )}

                <button
                  id="submit-new-class"
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60 dark:text-slate-950"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Salvando…" : "Adicionar aula"}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                <h2 className="text-base font-semibold text-foreground">
                  Aulas registradas ({subjectClasses.length})
                </h2>

                {subjectClasses.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/30 px-6 py-12 text-center">
                    <CalendarClock
                      className="h-8 w-8 text-foreground-muted/70"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm font-semibold text-foreground">
                      Nenhuma aula cadastrada ainda
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-foreground-muted">
                      Use o formulário ao lado para planejar ou registrar suas
                      primeiras aulas de {subject.name}.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {subjectClasses.map((item) => {
                      const linkedNote = notionNoteByClassId.get(item.id);
                      const isSyncing = syncingClassId === item.id;
                      const feedback = notionFeedbackByClass[item.id];

                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-border bg-surface p-4 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
                                <span className="rounded bg-surface-muted px-2 py-0.5 font-medium text-foreground">
                                  {CLASS_TYPE_LABELS[item.class_type]}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                  {formatDateTimePtBR(item.scheduled_at)} (
                                  {item.duration_minutes} min)
                                </span>
                              </div>
                              <h3 className="text-sm font-semibold text-foreground">
                                {item.title}
                              </h3>
                            </div>

                            <button
                              type="button"
                              onClick={() => void deleteClassSession(item.id)}
                              aria-label={`Excluir aula ${item.title}`}
                              className="rounded-lg p-1.5 text-foreground-muted transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
                            {CLASS_STATUS_ORDER.map((s) => {
                              const active = item.status === s;
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => void updateClassStatus(item.id, s)}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                                    active
                                      ? "bg-accent-soft text-accent ring-1 ring-accent/30"
                                      : "bg-surface-muted text-foreground-muted hover:text-foreground"
                                  }`}
                                >
                                  {active && (
                                    <CheckCircle2
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {CLASS_STATUS_LABELS[s]}
                                </button>
                              );
                            })}
                          </div>

                          {/* Ações do Notion por aula */}
                          <div className="mt-3 flex flex-col gap-2 border-t border-border/70 pt-3">
                            {!linkedNote ? (
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-foreground-muted">
                                  Sem resumo vinculado no Notion
                                </span>
                                <button
                                  id={`create-notion-summary-${item.id}`}
                                  type="button"
                                  onClick={() => setTemplateModalClass(item)}
                                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-accent-strong dark:text-slate-950"
                                >
                                  <FilePlus2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  Criar resumo no Notion
                                </button>
                              </div>
                            ) : (
                              <>
                                <div className="flex flex-wrap items-center gap-2">
                                  <a
                                    href={linkedNote.notion_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
                                  >
                                    <ExternalLink
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Abrir no Notion
                                  </a>

                                  <button
                                    type="button"
                                    disabled={isSyncing}
                                    onClick={() => void handleSyncNotion(item.id)}
                                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
                                  >
                                    {isSyncing ? (
                                      <Loader2
                                        className="h-3.5 w-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <RefreshCw
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {isSyncing ? "Sincronizando…" : "Sincronizar"}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setSummaryDrawerClassId(item.id)}
                                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface-muted/60 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
                                  >
                                    <BookOpenText
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    Ver resumo
                                  </button>
                                </div>

                                {linkedNote.last_synced_at && (
                                  <p className="font-mono text-[11px] text-foreground-muted">
                                    Sincronizado em{" "}
                                    {formatDateTimePtBR(linkedNote.last_synced_at)}
                                  </p>
                                )}
                              </>
                            )}

                            {feedback && (
                              <p
                                role="status"
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                                  feedback.type === "error"
                                    ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                    : feedback.type === "success"
                                      ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                      : "bg-surface-muted text-foreground-muted"
                                }`}
                              >
                                {feedback.message}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* ABA TEMAS DO PLANO DE ENSINO */}
          {activeTab === "plano" && (
            <div className="space-y-6">
              {orderedTopics.length === 0 && subjectAssessments.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted/35 px-6 py-14 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                    <BookMarked className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-foreground">
                    Plano de Ensino 2027 pendente
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-foreground-muted">
                    Importe a árvore de temas, aulas previstas e datas de
                    provas, trabalhos e seminários de{" "}
                    <strong className="text-foreground">{subject.name}</strong>{" "}
                    por JSON estruturado ou cadastro manual rápido — já
                    sincronizando com o Google Agenda.
                  </p>
                  <button
                    id="import-syllabus-btn"
                    type="button"
                    onClick={() => setImporterOpen(true)}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-accent-strong dark:text-slate-950"
                  >
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    Importar Plano de Ensino
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-foreground">
                        Plano de Ensino ({orderedTopics.length}{" "}
                        {orderedTopics.length === 1 ? "tema" : "temas"})
                      </h2>
                      <p className="text-xs text-foreground-muted">
                        Clique no status de domínio para acompanhar seu progresso
                        em cada tópico.
                      </p>
                    </div>
                    <button
                      id="import-syllabus-btn"
                      type="button"
                      onClick={() => setImporterOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-accent-strong dark:text-slate-950"
                    >
                      <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                      Importar / Adicionar itens
                    </button>
                  </div>

                  {/* Avaliações e entregas vinculadas à disciplina */}
                  {subjectAssessments.length > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/35 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                        <CalendarCheck2
                          className="h-3.5 w-3.5 text-accent"
                          aria-hidden="true"
                        />
                        Provas, Trabalhos e Seminários ({subjectAssessments.length})
                      </h3>
                      <ul className="divide-y divide-border/70">
                        {subjectAssessments.map((event) => {
                          const meta = EVENT_TYPE_META[event.event_type];
                          return (
                            <li
                              key={event.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-foreground">
                                  {formatDateRangePtBR(
                                    event.start_date,
                                    event.end_date
                                  )}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="font-semibold text-foreground">
                                  {event.title}
                                </span>
                                {event.assessment_weight && (
                                  <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-foreground-muted ring-1 ring-border">
                                    Peso: {event.assessment_weight}
                                  </span>
                                )}
                              </div>
                              {event.google_event_id && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Google Agenda
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Árvore hierárquica de temas */}
                  {orderedTopics.length > 0 && (
                    <ul className="divide-y divide-border/80 rounded-xl border border-border bg-surface">
                      {orderedTopics.map(({ topic, depth }) => {
                        const masteryMeta =
                          MASTERY_STATUS_META[topic.mastery_status];
                        const nextIndex =
                          (MASTERY_ORDER.indexOf(topic.mastery_status) + 1) %
                          MASTERY_ORDER.length;
                        const nextMastery = MASTERY_ORDER[nextIndex];

                        return (
                          <li
                            key={topic.id}
                            style={{ paddingLeft: `${depth * 20 + 16}px` }}
                            className="flex flex-wrap items-center justify-between gap-2 py-3 pr-4 text-sm"
                          >
                            <div className="min-w-0">
                              <span
                                className={
                                  depth === 0
                                    ? "font-semibold text-foreground"
                                    : "text-foreground"
                                }
                              >
                                {topic.code ? (
                                  <span className="mr-1.5 font-mono text-xs font-semibold text-accent">
                                    {topic.code}
                                  </span>
                                ) : null}
                                {topic.title}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                void updateTopicMastery(topic.id, nextMastery)
                              }
                              title="Clique para avançar o status de domínio"
                              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-85 ${masteryMeta.badgeClass}`}
                            >
                              {masteryMeta.label}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}

          {/* ABA REVISÕES */}
          {activeTab === "revisoes" && (
            <div className="space-y-4">
              {subjectReviews.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted/35 px-6 py-14 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                    <Brain className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold text-foreground">
                    Nenhum item de revisão FSRS nesta disciplina
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-foreground-muted">
                    Conceitos, flashcards e cadernos de erros sincronizados com
                    o Notion aparecerão aqui com agendamento adaptativo via{" "}
                    <code className="font-mono text-xs">ts-fsrs</code>.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {subjectReviews.map((review) => (
                    <li
                      key={review.id}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <span className="font-medium text-foreground">
                        {review.prompt ?? review.item_type}
                      </span>
                      <span className="font-mono text-xs text-foreground-muted">
                        {review.due_date.slice(0, 10)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      <SyllabusImporterModal
        open={importerOpen}
        onClose={() => setImporterOpen(false)}
        subject={subject}
        links={links}
        onImported={refreshData}
      />

      <NotionTemplateModal
        open={Boolean(templateModalClass)}
        classItem={templateModalClass}
        subject={subject}
        onClose={() => setTemplateModalClass(null)}
        onCreated={(note, classStatus) => {
          upsertNotionNote(note, classStatus);
          if (note.class_id) {
            setNotionFeedbackByClass((prev) => ({
              ...prev,
              [note.class_id!]: {
                type: "success",
                message: "Página criada no Notion e vinculada à aula.",
              },
            }));
          }
        }}
      />

      <NotionSummaryDrawer
        open={Boolean(summaryDrawerClass && summaryDrawerNote)}
        classItem={summaryDrawerClass}
        note={summaryDrawerNote}
        subject={subject}
        syncing={
          Boolean(summaryDrawerClass && syncingClassId === summaryDrawerClass.id)
        }
        feedback={
          summaryDrawerClass
            ? notionFeedbackByClass[summaryDrawerClass.id] ?? null
            : null
        }
        onSync={(classId) => void handleSyncNotion(classId)}
        onClose={() => setSummaryDrawerClassId(null)}
      />
    </div>
  );
}
