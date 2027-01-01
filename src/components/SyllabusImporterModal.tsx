"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  BookMarked,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileJson,
  ListPlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  buildSyllabusPromptTemplate,
  countTopicNodes,
  syllabusJsonInputSchema,
  type SyllabusClassInput,
  type SyllabusImportApiResponse,
  type SyllabusImportTopicNode,
  type SyllabusImportantDateInput,
} from "@/lib/syllabus-import";
import { CLASS_TYPE_LABELS } from "@/lib/mock-data";
import type {
  AssessmentEventType,
  ClassType,
  Semester,
  SemesterCode,
  Subject,
  SubjectSemester,
} from "@/lib/types";

interface SyllabusImporterModalProps {
  open: boolean;
  onClose: () => void;
  subject: Subject;
  links: Array<{ link: SubjectSemester; semester: Semester }>;
  onImported: () => Promise<void>;
}

type ModalStep = "input" | "review" | "done";
type InputTab = "json" | "manual";

interface FlatTopicRow {
  uid: string;
  code: string;
  title: string;
  level: 0 | 1 | 2;
}

interface ReviewDateRow {
  uid: string;
  title: string;
  event_type: AssessmentEventType;
  start_date: string;
  end_date: string;
  assessment_weight: string;
  description: string;
  semester_code: SemesterCode;
  sync_to_google: boolean;
}

interface ReviewClassRow {
  uid: string;
  title: string;
  date: string;
  time: string;
  duration_minutes: number;
  class_type: ClassType;
  topic_titles: string[];
}

function makeUid(prefix: string, idx: number): string {
  return `${prefix}-${Date.now()}-${idx}-${Math.floor(Math.random() * 10000)}`;
}

function flattenTopicTree(
  nodes: SyllabusImportTopicNode[],
  level: 0 | 1 | 2 = 0
): FlatTopicRow[] {
  const rows: FlatTopicRow[] = [];
  nodes.forEach((node, idx) => {
    rows.push({
      uid: makeUid(`t${level}`, idx),
      code: node.code ?? "",
      title: node.title,
      level,
    });
    if (node.children?.length) {
      const nextLevel = (level < 2 ? level + 1 : 2) as 0 | 1 | 2;
      rows.push(...flattenTopicTree(node.children, nextLevel));
    }
  });
  return rows;
}

function rebuildTopicTree(rows: FlatTopicRow[]): SyllabusImportTopicNode[] {
  const roots: SyllabusImportTopicNode[] = [];
  const stack: Array<{ level: number; node: SyllabusImportTopicNode }> = [];

  for (const row of rows) {
    const trimmedTitle = row.title.trim();
    if (!trimmedTitle) continue;
    const node: SyllabusImportTopicNode = {
      code: row.code.trim() || null,
      title: trimmedTitle,
      children: [],
    };

    while (stack.length > 0 && stack[stack.length - 1].level >= row.level) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      const parent = stack[stack.length - 1].node;
      parent.children = parent.children ?? [];
      parent.children.push(node);
    }

    stack.push({ level: row.level, node });
  }

  return roots;
}

export function SyllabusImporterModal({
  open,
  onClose,
  subject,
  links,
  onImported,
}: SyllabusImporterModalProps) {
  const isAnnual = subject.periodicity === "anual";
  const defaultSemesterCode: SemesterCode =
    links[0]?.semester.code ?? "2027.1";
  const defaultTime = subject.shift === "manha" ? "08:00" : "14:10";

  const [step, setStep] = useState<ModalStep>("input");
  const [inputTab, setInputTab] = useState<InputTab>("json");

  // Aba JSON
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Aba Cadastro Manual Rápido
  const [manualTopicCode, setManualTopicCode] = useState("");
  const [manualTopicTitle, setManualTopicTitle] = useState("");
  const [manualTopicLevel, setManualTopicLevel] = useState<0 | 1 | 2>(0);

  const [manualDateTitle, setManualDateTitle] = useState("");
  const [manualDateType, setManualDateType] =
    useState<AssessmentEventType>("prova");
  const [manualStartDate, setManualStartDate] = useState(
    defaultSemesterCode === "2027.2" ? "2027-09-20" : "2027-04-15"
  );
  const [manualEndDate, setManualEndDate] = useState("");
  const [manualWeight, setManualWeight] = useState("");
  const [manualDescription, setManualDescription] = useState("");
  const [manualSemesterCode, setManualSemesterCode] =
    useState<SemesterCode>(defaultSemesterCode);

  const [manualError, setManualError] = useState<string | null>(null);

  // Estado da Tela de Revisão editável
  const [reviewTopics, setReviewTopics] = useState<FlatTopicRow[]>([]);
  const [reviewClasses, setReviewClasses] = useState<ReviewClassRow[]>([]);
  const [reviewDates, setReviewDates] = useState<ReviewDateRow[]>([]);
  const [syncSelectedToGoogle, setSyncSelectedToGoogle] = useState(true);

  // Envio e resultado
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [importResult, setImportResult] =
    useState<SyllabusImportApiResponse | null>(null);

  const promptTemplate = useMemo(
    () => buildSyllabusPromptTemplate(subject, links),
    [subject, links]
  );

  if (!open) return null;

  const selectedGoogleDatesCount = reviewDates.filter(
    (d) => d.sync_to_google
  ).length;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptTemplate);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setJsonError(
        "Não foi possível copiar automaticamente. Use o botão 'Carregar exemplo' para ver o modelo JSON."
      );
    }
  };

  const handleLoadExampleJson = () => {
    const marker = "Modelo JSON:\n";
    const idx = promptTemplate.indexOf(marker);
    if (idx !== -1) {
      setJsonText(promptTemplate.slice(idx + marker.length));
      setJsonError(null);
    }
  };

  const handleValidateJson = () => {
    setJsonError(null);
    const trimmed = jsonText.trim();
    if (!trimmed) {
      setJsonError("Cole o JSON estruturado do plano de ensino para continuar.");
      return;
    }

    // Remove cercas markdown ```json ... ``` caso o usuário cole direto da IA
    const cleaned = trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let rawParsed: unknown;
    try {
      rawParsed = JSON.parse(cleaned);
    } catch (err) {
      setJsonError(
        `JSON inválido: ${err instanceof Error ? err.message : "verifique vírgulas e aspas."}`
      );
      return;
    }

    const validated = syllabusJsonInputSchema.safeParse(rawParsed);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      const pathStr = firstIssue?.path?.length
        ? ` (${firstIssue.path.join(".")})`
        : "";
      setJsonError(
        `Erro de validação${pathStr}: ${firstIssue?.message ?? "estrutura inválida."}`
      );
      return;
    }

    const data = validated.data;
    setReviewTopics(flattenTopicTree(data.topics));
    setReviewClasses(
      (data.classes ?? []).map((cls, idx) => ({
        uid: makeUid("cls", idx),
        title: cls.title,
        date: cls.date,
        time: cls.time ?? defaultTime,
        duration_minutes: cls.duration_minutes ?? 100,
        class_type: cls.class_type ?? "teorica",
        topic_titles: cls.topic_titles ?? [],
      }))
    );
    setReviewDates(
      data.important_dates.map((item, idx) => ({
        uid: makeUid("dt", idx),
        title: item.title,
        event_type: item.event_type,
        start_date: item.start_date,
        end_date: item.end_date ?? "",
        assessment_weight: item.assessment_weight ?? "",
        description: item.description ?? "",
        semester_code:
          item.semester_code ??
          (isAnnual && item.start_date >= "2027-07-15"
            ? "2027.2"
            : defaultSemesterCode),
        sync_to_google: item.sync_to_google !== false,
      }))
    );

    setSubmitError(null);
    setStep("review");
  };

  const handleAddManualTopic = () => {
    setManualError(null);
    if (!manualTopicTitle.trim()) {
      setManualError("Informe o título do tema antes de adicionar.");
      return;
    }
    setReviewTopics((prev) => [
      ...prev,
      {
        uid: makeUid("mt", prev.length),
        code: manualTopicCode.trim(),
        title: manualTopicTitle.trim(),
        level: manualTopicLevel,
      },
    ]);
    setManualTopicCode("");
    setManualTopicTitle("");
  };

  const handleAddManualDate = () => {
    setManualError(null);
    if (!manualDateTitle.trim()) {
      setManualError("Informe o título da prova, trabalho ou seminário.");
      return;
    }
    if (!manualStartDate) {
      setManualError("Informe a data de início.");
      return;
    }
    if (manualEndDate && manualEndDate < manualStartDate) {
      setManualError("A data final não pode ser anterior à data inicial.");
      return;
    }
    setReviewDates((prev) => [
      ...prev,
      {
        uid: makeUid("md", prev.length),
        title: manualDateTitle.trim(),
        event_type: manualDateType,
        start_date: manualStartDate,
        end_date: manualEndDate,
        assessment_weight: manualWeight.trim(),
        description: manualDescription.trim(),
        semester_code: isAnnual ? manualSemesterCode : defaultSemesterCode,
        sync_to_google: true,
      },
    ]);
    setManualDateTitle("");
    setManualEndDate("");
    setManualWeight("");
    setManualDescription("");
  };

  const handleProceedManualToReview = () => {
    setManualError(null);
    if (reviewTopics.length === 0 && reviewDates.length === 0) {
      setManualError(
        "Adicione pelo menos um tema ou uma data de prova/trabalho antes de revisar."
      );
      return;
    }
    setSubmitError(null);
    setStep("review");
  };

  const handleConfirmImport = async () => {
    setSubmitError(null);

    const topicTree = rebuildTopicTree(reviewTopics);
    const cleanedClasses: SyllabusClassInput[] = reviewClasses
      .filter((c) => c.title.trim() && c.date)
      .map((c) => ({
        title: c.title.trim(),
        date: c.date,
        time: c.time || defaultTime,
        duration_minutes: c.duration_minutes || 100,
        class_type: c.class_type,
        topic_titles: c.topic_titles,
      }));

    const cleanedDates: SyllabusImportantDateInput[] = reviewDates
      .filter((d) => d.title.trim() && d.start_date)
      .map((d) => ({
        title: d.title.trim(),
        event_type: d.event_type,
        start_date: d.start_date,
        end_date: d.end_date.trim() || null,
        assessment_weight: d.assessment_weight.trim() || null,
        description: d.description.trim() || null,
        semester_code: d.semester_code,
        sync_to_google: d.sync_to_google,
      }));

    if (
      countTopicNodes(topicTree) === 0 &&
      cleanedClasses.length === 0 &&
      cleanedDates.length === 0
    ) {
      setSubmitError(
        "Mantenha pelo menos um tema, aula ou data importante para importar."
      );
      return;
    }

    for (const d of cleanedDates) {
      if (d.end_date && d.end_date < d.start_date) {
        setSubmitError(
          `Data final inválida em "${d.title}": deve ser igual ou posterior à data inicial.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/subjects/${encodeURIComponent(subject.id)}/import-syllabus`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topics: topicTree,
            classes: cleanedClasses,
            important_dates: cleanedDates,
            sync_selected_to_google: syncSelectedToGoogle,
          }),
        }
      );

      const json = (await response.json()) as SyllabusImportApiResponse;
      if (!response.ok || !json.ok) {
        setSubmitError(
          json.error ??
            `Não foi possível salvar o plano de ensino (HTTP ${response.status}).`
        );
        return;
      }

      setImportResult(json);
      await onImported();
      setStep("done");
    } catch {
      setSubmitError(
        "Erro de conexão ao importar o plano de ensino. Tente novamente."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseModal = () => {
    setStep("input");
    setJsonError(null);
    setManualError(null);
    setSubmitError(null);
    setImportResult(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-importer-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
        {/* Cabeçalho fixo */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: subject.color }}
                aria-hidden="true"
              />
              <span className="font-mono text-xs font-semibold text-foreground-muted">
                {subject.code}
              </span>
              <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                {step === "input"
                  ? "1. Entrada"
                  : step === "review"
                    ? "2. Revisão editável"
                    : "3. Concluído"}
              </span>
            </div>
            <h2
              id="syllabus-importer-title"
              className="mt-1 text-lg font-semibold tracking-tight text-foreground sm:text-xl"
            >
              Importar Plano de Ensino — {subject.name}
            </h2>
          </div>

          <button
            id="close-syllabus-importer"
            type="button"
            onClick={handleCloseModal}
            aria-label="Fechar importador"
            className="rounded-xl p-2 text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* PASSO 1: ENTRADA (JSON OU MANUAL) */}
          {step === "input" && (
            <div className="space-y-5">
              <div
                role="tablist"
                aria-label="Modo de importação"
                className="grid grid-cols-2 gap-1.5 rounded-xl bg-surface-muted p-1"
              >
                <button
                  id="importer-tab-json"
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "json"}
                  onClick={() => setInputTab("json")}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                    inputTab === "json"
                      ? "bg-surface text-accent shadow-xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  <FileJson className="h-4 w-4" aria-hidden="true" />
                  Colar JSON Estruturado
                </button>
                <button
                  id="importer-tab-manual"
                  type="button"
                  role="tab"
                  aria-selected={inputTab === "manual"}
                  onClick={() => setInputTab("manual")}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                    inputTab === "manual"
                      ? "bg-surface text-accent shadow-xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  <ListPlus className="h-4 w-4" aria-hidden="true" />
                  Cadastro Manual Rápido
                </button>
              </div>

              {inputTab === "json" ? (
                <div className="space-y-4">
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface-muted/45 p-4 sm:flex-row sm:items-center">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-foreground">
                        Gere o JSON a partir do PDF do Plano de Ensino UFCSPA
                      </p>
                      <p className="text-xs text-foreground-muted">
                        Copie o prompt com o modelo JSON exato para{" "}
                        <strong className="text-foreground">
                          {subject.name}
                        </strong>{" "}
                        (temas hierárquicos, aulas previstas e provas/trabalhos).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        id="copy-syllabus-prompt-btn"
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
                      >
                        {copiedPrompt ? (
                          <>
                            <ClipboardCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Prompt copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copiar prompt/modelo JSON
                          </>
                        )}
                      </button>
                      <button
                        id="load-example-json-btn"
                        type="button"
                        onClick={handleLoadExampleJson}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Carregar exemplo
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="syllabus-json-textarea"
                      className="block text-xs font-semibold text-foreground"
                    >
                      JSON Estruturado (`topics`, `classes`, `important_dates`)
                    </label>
                    <textarea
                      id="syllabus-json-textarea"
                      rows={12}
                      value={jsonText}
                      onChange={(e) => setJsonText(e.target.value)}
                      placeholder='{"topics": [...], "classes": [...], "important_dates": [...]}'
                      className="w-full rounded-xl border border-border bg-surface-muted/35 p-3.5 font-mono text-xs leading-relaxed text-foreground placeholder:text-foreground-muted/60 focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>

                  {jsonError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{jsonError}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Bloco Manual: Temas */}
                  <div className="space-y-3 rounded-xl border border-border bg-surface-muted/35 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <BookMarked className="h-4 w-4 text-accent" />
                        Temas do Plano ({reviewTopics.length})
                      </h3>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={manualTopicCode}
                        onChange={(e) => setManualTopicCode(e.target.value)}
                        placeholder="Código (ex: 1.1)"
                        className="rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-xs text-foreground focus:border-accent focus:outline-none"
                      />
                      <select
                        value={manualTopicLevel}
                        onChange={(e) =>
                          setManualTopicLevel(
                            Number(e.target.value) as 0 | 1 | 2
                          )
                        }
                        className="col-span-2 rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                      >
                        <option value={0}>Nível 1 — Unidade</option>
                        <option value={1}>Nível 2 — Tema</option>
                        <option value={2}>Nível 3 — Subtema</option>
                      </select>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={manualTopicTitle}
                        onChange={(e) => setManualTopicTitle(e.target.value)}
                        placeholder="Nome da unidade, tema ou subtema"
                        className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddManualTopic}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-strong dark:text-slate-950"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Incluir
                      </button>
                    </div>

                    {reviewTopics.length > 0 && (
                      <ul className="max-h-48 space-y-1.5 overflow-y-auto pt-1">
                        {reviewTopics.map((t) => (
                          <li
                            key={t.uid}
                            style={{ paddingLeft: `${t.level * 14 + 10}px` }}
                            className="flex items-center justify-between gap-2 rounded-lg bg-surface py-1.5 pr-2 text-xs ring-1 ring-border/70"
                          >
                            <span className="truncate text-foreground">
                              {t.code ? (
                                <strong className="mr-1 font-mono text-accent">
                                  {t.code}
                                </strong>
                              ) : null}
                              {t.title}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewTopics((prev) =>
                                  prev.filter((item) => item.uid !== t.uid)
                                )
                              }
                              className="text-foreground-muted hover:text-rose-600"
                              aria-label={`Remover tema ${t.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Bloco Manual: Provas, Trabalhos e Seminários */}
                  <div className="space-y-3 rounded-xl border border-border bg-surface-muted/35 p-4">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <CalendarCheck2 className="h-4 w-4 text-accent" />
                      Provas, Trabalhos e Seminários ({reviewDates.length})
                    </h3>

                    <input
                      type="text"
                      value={manualDateTitle}
                      onChange={(e) => setManualDateTitle(e.target.value)}
                      placeholder="Ex.: Prova Teórica 1 (P1) ou Entrega de Caso"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={manualDateType}
                        onChange={(e) =>
                          setManualDateType(
                            e.target.value as AssessmentEventType
                          )
                        }
                        className="rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                      >
                        <option value="prova">Prova</option>
                        <option value="trabalho">Trabalho</option>
                        <option value="seminario">Seminário</option>
                      </select>

                      <input
                        type="text"
                        value={manualWeight}
                        onChange={(e) => setManualWeight(e.target.value)}
                        placeholder="Peso (ex: 30% ou 2,0 pts)"
                        className="rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <span className="block text-[11px] text-foreground-muted">
                          Data inicial
                        </span>
                        <input
                          type="date"
                          value={manualStartDate}
                          onChange={(e) => setManualStartDate(e.target.value)}
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="block text-[11px] text-foreground-muted">
                          Data final (opcional)
                        </span>
                        <input
                          type="date"
                          value={manualEndDate}
                          onChange={(e) => setManualEndDate(e.target.value)}
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                        />
                      </div>
                    </div>

                    {isAnnual && (
                      <div className="space-y-1">
                        <span className="block text-[11px] text-foreground-muted">
                          Semestre (disciplina anual)
                        </span>
                        <select
                          value={manualSemesterCode}
                          onChange={(e) =>
                            setManualSemesterCode(
                              e.target.value as SemesterCode
                            )
                          }
                          className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                        >
                          <option value="2027.1">2027/1 — 5º Semestre</option>
                          <option value="2027.2">2027/2 — 6º Semestre</option>
                        </select>
                      </div>
                    )}

                    <input
                      type="text"
                      value={manualDescription}
                      onChange={(e) => setManualDescription(e.target.value)}
                      placeholder="Observação / conteúdo cobrado (opcional)"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={handleAddManualDate}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent-strong dark:text-slate-950"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar data importante
                    </button>

                    {reviewDates.length > 0 && (
                      <ul className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                        {reviewDates.map((d) => (
                          <li
                            key={d.uid}
                            className="flex items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5 text-xs ring-1 ring-border/70"
                          >
                            <span className="truncate text-foreground">
                              <strong className="mr-1.5 font-mono text-accent">
                                {d.start_date}
                              </strong>
                              {d.title}
                              {d.assessment_weight
                                ? ` (${d.assessment_weight})`
                                : ""}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewDates((prev) =>
                                  prev.filter((item) => item.uid !== d.uid)
                                )
                              }
                              className="text-foreground-muted hover:text-rose-600"
                              aria-label={`Remover data ${d.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {manualError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 lg:col-span-2 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{manualError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PASSO 2: TELA DE REVISÃO EDITÁVEL */}
          {step === "review" && (
            <div className="space-y-6">
              {/* Toggle global Google Agenda */}
              <label
                htmlFor="toggle-sync-google-now"
                className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-accent/30 bg-accent-soft/70 p-4"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-foreground">
                    Sincronizar datas selecionadas com o Google Agenda agora
                  </p>
                  <p className="text-xs text-foreground-muted">
                    {selectedGoogleDatesCount} de {reviewDates.length} data(s)
                    marcada(s) — com título{" "}
                    <code className="font-mono">[{subject.name}]</code> e
                    lembretes automáticos (7 dias e 1 dia antes).
                  </p>
                </div>
                <input
                  id="toggle-sync-google-now"
                  type="checkbox"
                  checked={syncSelectedToGoogle}
                  onChange={(e) => setSyncSelectedToGoogle(e.target.checked)}
                  className="h-5 w-5 accent-teal-700"
                />
              </label>

              {/* Revisão: Datas Importantes (Provas, Trabalhos e Seminários) */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <CalendarCheck2 className="h-4 w-4 text-accent" />
                    Provas, Trabalhos e Seminários ({reviewDates.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setReviewDates((prev) => [
                        ...prev,
                        {
                          uid: makeUid("rd", prev.length),
                          title: "Nova Avaliação",
                          event_type: "prova",
                          start_date:
                            defaultSemesterCode === "2027.2"
                              ? "2027-09-20"
                              : "2027-04-15",
                          end_date: "",
                          assessment_weight: "",
                          description: "",
                          semester_code: defaultSemesterCode,
                          sync_to_google: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar data
                  </button>
                </div>

                {reviewDates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
                    Nenhuma prova, trabalho ou seminário nesta importação.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {reviewDates.map((item) => (
                      <div
                        key={item.uid}
                        className="rounded-xl border border-border bg-surface-muted/35 p-3.5 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              setReviewDates((prev) =>
                                prev.map((d) =>
                                  d.uid === item.uid
                                    ? { ...d, title: e.target.value }
                                    : d
                                )
                              )
                            }
                            aria-label="Título da avaliação"
                            className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-foreground sm:col-span-5"
                          />
                          <select
                            value={item.event_type}
                            onChange={(e) =>
                              setReviewDates((prev) =>
                                prev.map((d) =>
                                  d.uid === item.uid
                                    ? {
                                        ...d,
                                        event_type: e.target
                                          .value as AssessmentEventType,
                                      }
                                    : d
                                )
                              )
                            }
                            aria-label="Tipo de evento"
                            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-foreground sm:col-span-2"
                          >
                            <option value="prova">Prova</option>
                            <option value="trabalho">Trabalho</option>
                            <option value="seminario">Seminário</option>
                          </select>
                          <input
                            type="date"
                            value={item.start_date}
                            onChange={(e) =>
                              setReviewDates((prev) =>
                                prev.map((d) =>
                                  d.uid === item.uid
                                    ? { ...d, start_date: e.target.value }
                                    : d
                                )
                              )
                            }
                            aria-label="Data inicial"
                            className="rounded-lg border border-border bg-surface px-2 py-1.5 font-mono text-xs text-foreground sm:col-span-3"
                          />
                          <input
                            type="text"
                            value={item.assessment_weight}
                            onChange={(e) =>
                              setReviewDates((prev) =>
                                prev.map((d) =>
                                  d.uid === item.uid
                                    ? {
                                        ...d,
                                        assessment_weight: e.target.value,
                                      }
                                    : d
                                )
                              )
                            }
                            placeholder="Peso"
                            aria-label="Peso da avaliação"
                            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-foreground sm:col-span-2"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
                              <input
                                type="checkbox"
                                checked={item.sync_to_google}
                                onChange={(e) =>
                                  setReviewDates((prev) =>
                                    prev.map((d) =>
                                      d.uid === item.uid
                                        ? {
                                            ...d,
                                            sync_to_google: e.target.checked,
                                          }
                                        : d
                                    )
                                  )
                                }
                                className="h-4 w-4 accent-teal-700"
                              />
                              Enviar ao Google Agenda
                            </label>

                            {isAnnual && (
                              <select
                                value={item.semester_code}
                                onChange={(e) =>
                                  setReviewDates((prev) =>
                                    prev.map((d) =>
                                      d.uid === item.uid
                                        ? {
                                            ...d,
                                            semester_code: e.target
                                              .value as SemesterCode,
                                          }
                                        : d
                                    )
                                  )
                                }
                                aria-label="Semestre do evento"
                                className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-[11px] text-foreground"
                              >
                                <option value="2027.1">2027/1</option>
                                <option value="2027.2">2027/2</option>
                              </select>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setReviewDates((prev) =>
                                prev.filter((d) => d.uid !== item.uid)
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs text-foreground-muted hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remover
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Revisão: Temas do Plano */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <BookMarked className="h-4 w-4 text-accent" />
                    Temas do Plano de Ensino ({reviewTopics.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setReviewTopics((prev) => [
                        ...prev,
                        {
                          uid: makeUid("rt", prev.length),
                          code: "",
                          title: "Novo tema",
                          level: 0,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar tema
                  </button>
                </div>

                {reviewTopics.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
                    Nenhum tema listado.
                  </p>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {reviewTopics.map((topic) => (
                      <div
                        key={topic.uid}
                        style={{ marginLeft: `${topic.level * 16}px` }}
                        className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/35 p-2"
                      >
                        <input
                          type="text"
                          value={topic.code}
                          onChange={(e) =>
                            setReviewTopics((prev) =>
                              prev.map((t) =>
                                t.uid === topic.uid
                                  ? { ...t, code: e.target.value }
                                  : t
                              )
                            )
                          }
                          placeholder="Cód."
                          aria-label="Código do tema"
                          className="w-16 rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs text-foreground"
                        />
                        <input
                          type="text"
                          value={topic.title}
                          onChange={(e) =>
                            setReviewTopics((prev) =>
                              prev.map((t) =>
                                t.uid === topic.uid
                                  ? { ...t, title: e.target.value }
                                  : t
                              )
                            )
                          }
                          aria-label="Título do tema"
                          className="flex-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-foreground"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReviewTopics((prev) =>
                              prev.filter((t) => t.uid !== topic.uid)
                            )
                          }
                          className="rounded-md p-1 text-foreground-muted hover:text-rose-600"
                          aria-label={`Remover tema ${topic.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Revisão: Aulas Previstas */}
              {reviewClasses.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <CalendarClock className="h-4 w-4 text-accent" />
                    Aulas Previstas ({reviewClasses.length})
                  </h3>
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {reviewClasses.map((cls) => (
                      <div
                        key={cls.uid}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-muted/35 p-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <input
                          type="text"
                          value={cls.title}
                          onChange={(e) =>
                            setReviewClasses((prev) =>
                              prev.map((c) =>
                                c.uid === cls.uid
                                  ? { ...c, title: e.target.value }
                                  : c
                              )
                            )
                          }
                          aria-label="Título da aula"
                          className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-foreground sm:col-span-5"
                        />
                        <input
                          type="date"
                          value={cls.date}
                          onChange={(e) =>
                            setReviewClasses((prev) =>
                              prev.map((c) =>
                                c.uid === cls.uid
                                  ? { ...c, date: e.target.value }
                                  : c
                              )
                            )
                          }
                          aria-label="Data da aula"
                          className="rounded-md border border-border bg-surface px-2 py-1 font-mono text-xs text-foreground sm:col-span-3"
                        />
                        <select
                          value={cls.class_type}
                          onChange={(e) =>
                            setReviewClasses((prev) =>
                              prev.map((c) =>
                                c.uid === cls.uid
                                  ? {
                                      ...c,
                                      class_type: e.target.value as ClassType,
                                    }
                                  : c
                              )
                            )
                          }
                          aria-label="Tipo da aula"
                          className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-foreground sm:col-span-3"
                        >
                          {(Object.keys(CLASS_TYPE_LABELS) as ClassType[]).map(
                            (ct) => (
                              <option key={ct} value={ct}>
                                {CLASS_TYPE_LABELS[ct]}
                              </option>
                            )
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setReviewClasses((prev) =>
                              prev.filter((c) => c.uid !== cls.uid)
                            )
                          }
                          className="inline-flex justify-end text-foreground-muted hover:text-rose-600 sm:col-span-1"
                          aria-label={`Remover aula ${cls.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}
            </div>
          )}

          {/* PASSO 3: CONCLUSÃO */}
          {step === "done" && importResult && (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800/70">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-foreground">
                Plano de Ensino importado!
              </h3>
              <p className="mt-2 max-w-lg text-sm font-medium text-accent">
                {importResult.summary}
              </p>
              {importResult.googleSync?.error && (
                <p className="mt-3 max-w-lg rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  Aviso do Google Agenda: {importResult.googleSync.error}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Rodapé fixo com ações */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-muted/35 px-5 py-3.5 sm:px-6">
          {step === "input" && (
            <>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground-muted hover:text-foreground"
              >
                Cancelar
              </button>
              <button
                id="syllabus-next-review-btn"
                type="button"
                onClick={
                  inputTab === "json"
                    ? handleValidateJson
                    : handleProceedManualToReview
                }
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {inputTab === "json"
                  ? "Validar e revisar"
                  : "Ir para tela de revisão"}
              </button>
            </>
          )}

          {step === "review" && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep("input")}
                className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground-muted hover:text-foreground disabled:opacity-50"
              >
                Voltar à entrada
              </button>
              <button
                id="syllabus-confirm-import-btn"
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:opacity-60 dark:text-slate-950"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Salvando plano e sincronizando…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmar e importar plano
                  </>
                )}
              </button>
            </>
          )}

          {step === "done" && (
            <button
              id="syllabus-done-close-btn"
              type="button"
              onClick={handleCloseModal}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-white hover:bg-accent-strong dark:text-slate-950"
            >
              Concluir
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
