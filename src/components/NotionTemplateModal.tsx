"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  FilePlus2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import {
  getRecommendedTemplate,
  NOTION_TEMPLATES,
} from "@/lib/notion-templates";
import type {
  ClassSession,
  ClassStatus,
  CreateClassNotionResponse,
  NotionNote,
  NotionTemplateId,
  Subject,
} from "@/lib/types";

interface NotionTemplateModalProps {
  open: boolean;
  classItem: ClassSession | null;
  subject: Subject;
  onClose: () => void;
  onCreated: (note: NotionNote, classStatus?: ClassStatus) => void;
}

export function NotionTemplateModal({
  open,
  classItem,
  subject,
  onClose,
  onCreated,
}: NotionTemplateModalProps) {
  if (!open || !classItem) return null;

  return (
    <NotionTemplateModalBody
      key={classItem.id}
      classItem={classItem}
      subject={subject}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}

function NotionTemplateModalBody({
  classItem,
  subject,
  onClose,
  onCreated,
}: {
  classItem: ClassSession;
  subject: Subject;
  onClose: () => void;
  onCreated: (note: NotionNote, classStatus?: ClassStatus) => void;
}) {
  // `livre` é sempre o padrão selecionado para confirmação em 1 toque
  const [selectedTemplate, setSelectedTemplate] =
    useState<NotionTemplateId>("livre");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recommendedTemplate = getRecommendedTemplate(subject.code);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [submitting, onClose]);

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/classes/${classItem.id}/notion`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ templateId: selectedTemplate }),
      });

      const payload = (await response.json()) as CreateClassNotionResponse;

      if (!response.ok || !payload.ok || !payload.note) {
        setError(
          payload.error ??
            "Não foi possível criar a página de resumo no Notion."
        );
        return;
      }

      onCreated(payload.note, payload.classStatus);
      onClose();
    } catch {
      setError(
        "Falha de comunicação com o servidor ao criar o resumo no Notion."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notion-template-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-xl sm:rounded-2xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent">
              <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Criar resumo no Notion</span>
            </div>
            <h2
              id="notion-template-modal-title"
              className="truncate text-base font-semibold text-foreground"
            >
              {classItem.title}
            </h2>
            <p className="text-xs text-foreground-muted">
              {subject.code} — {subject.name}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar modal"
            className="rounded-lg p-2 text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Lista de templates */}
        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          <p className="text-xs text-foreground-muted">
            Escolha a estrutura inicial da página. Todos os templates já incluem
            os temas do Plano de Ensino vinculados à aula no topo.
          </p>

          <div className="space-y-2.5" role="radiogroup" aria-label="Templates de resumo">
            {NOTION_TEMPLATES.map((template) => {
              const selected = selectedTemplate === template.id;
              const isRecommended =
                recommendedTemplate === template.id && template.id !== "livre";
              const isDefaultLivre = template.id === "livre";

              return (
                <button
                  key={template.id}
                  id={`notion-template-option-${template.id}`}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={submitting}
                  onClick={() => setSelectedTemplate(template.id)}
                  className={`flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-all disabled:opacity-60 ${
                    selected
                      ? "border-accent bg-accent-soft/55 ring-1 ring-accent"
                      : "border-border bg-surface hover:border-accent/50 hover:bg-surface-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {template.name}
                      </span>
                      {isDefaultLivre && (
                        <span className="rounded-md bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
                          Padrão · 1 toque
                        </span>
                      )}
                      {isRecommended && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800/70">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Sugerido
                        </span>
                      )}
                    </div>

                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selected
                          ? "border-accent bg-accent text-white dark:text-slate-950"
                          : "border-border bg-surface"
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-foreground-muted">
                    {template.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {template.sections.map((section) => (
                      <span
                        key={section}
                        className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-medium text-foreground-muted ring-1 ring-border/80"
                      >
                        {section}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="flex flex-col-reverse gap-2 border-t border-border bg-surface-muted/40 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground-muted transition-colors hover:text-foreground disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            id="confirm-create-notion-summary"
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-accent-strong disabled:opacity-60 dark:text-slate-950"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Criando no Notion…
              </>
            ) : (
              <>
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Criar página no Notion
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
