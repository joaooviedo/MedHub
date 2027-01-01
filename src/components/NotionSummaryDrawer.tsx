"use client";

import React, { useEffect } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import type { ClassSession, NotionNote, Subject } from "@/lib/types";

interface NotionSummaryDrawerProps {
  open: boolean;
  classItem: ClassSession | null;
  note: NotionNote | null;
  subject: Subject;
  syncing: boolean;
  feedback?: { type: "success" | "neutral" | "error"; message: string } | null;
  onSync: (classId: string) => void;
  onClose: () => void;
}

function formatSyncDateTimePtBR(isoString: string | null | undefined): string {
  if (!isoString) return "Nunca sincronizado";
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

function isSafeHref(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Renderiza formatação inline segura (links, código inline, negrito, itálico, tachado)
 * sem usar dangerouslySetInnerHTML.
 */
function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIndex}`;
    tokenIndex += 1;

    if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          >
            {renderInlineMarkdown(linkMatch[1], `${key}-a`)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith("~~")) {
      nodes.push(
        <del key={key} className="text-foreground-muted line-through">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-s`)}
        </del>
      );
    } else if (token.startsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {renderInlineMarkdown(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function MarkdownReader({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Bloco de código cercado (```)
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      elements.push(
        <div
          key={`code-${i}`}
          className="overflow-hidden rounded-xl border border-border bg-surface-muted/70"
        >
          {lang && (
            <div className="border-b border-border/70 px-3 py-1 font-mono text-[11px] font-medium text-foreground-muted">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-foreground">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Divisor
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${i}`} className="border-border" />);
      i += 1;
      continue;
    }

    // Títulos H1 / H2 / H3
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        elements.push(
          <h1
            key={`h1-${i}`}
            className="pt-2 text-xl font-bold tracking-tight text-foreground"
          >
            {renderInlineMarkdown(text, `h1-${i}`)}
          </h1>
        );
      } else if (level === 2) {
        elements.push(
          <h2
            key={`h2-${i}`}
            className="border-b border-border/70 pb-1.5 pt-3 text-base font-semibold tracking-tight text-foreground"
          >
            {renderInlineMarkdown(text, `h2-${i}`)}
          </h2>
        );
      } else {
        elements.push(
          <h3
            key={`h3-${i}`}
            className="pt-2 text-sm font-semibold text-foreground"
          >
            {renderInlineMarkdown(text, `h3-${i}`)}
          </h3>
        );
      }
      i += 1;
      continue;
    }

    // Blockquote / Callout
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      elements.push(
        <blockquote
          key={`quote-${i}`}
          className="space-y-1.5 rounded-xl border-l-4 border-accent bg-surface-muted/65 px-4 py-3 text-sm leading-relaxed text-foreground"
        >
          {quoteLines.map((qLine, qIdx) =>
            qLine ? (
              <p key={qIdx}>{renderInlineMarkdown(qLine, `q-${i}-${qIdx}`)}</p>
            ) : (
              <div key={qIdx} className="h-1" />
            )
          )}
        </blockquote>
      );
      continue;
    }

    // Tabela GFM
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableCells(trimmed);
      i += 2; // pula cabeçalho e separador
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      elements.push(
        <div
          key={`table-${i}`}
          className="overflow-x-auto rounded-xl border border-border"
        >
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-surface-muted/70 text-foreground">
              <tr>
                {headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b border-border px-3 py-2 font-semibold"
                  >
                    {renderInlineMarkdown(header, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="bg-surface">
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="px-3 py-2 align-top text-foreground-muted"
                    >
                      {renderInlineMarkdown(
                        row[cIdx] ?? "",
                        `td-${i}-${rIdx}-${cIdx}`
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Lista não ordenada / checklist / toggle
    if (/^\s*[-*]\s+/.test(line)) {
      const items: Array<{
        indent: number;
        text: string;
        checked: boolean | null;
      }> = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const raw = lines[i];
        const indent = Math.min(
          Math.floor((raw.match(/^(\s*)/)?.[1].length ?? 0) / 2),
          4
        );
        const body = raw.replace(/^\s*[-*]\s+/, "");
        const checkMatch = body.match(/^\[([ xX])\]\s+(.*)$/);
        if (checkMatch) {
          items.push({
            indent,
            checked: checkMatch[1].toLowerCase() === "x",
            text: checkMatch[2],
          });
        } else {
          items.push({ indent, checked: null, text: body });
        }
        i += 1;
      }

      elements.push(
        <ul key={`ul-${i}`} className="space-y-1.5 text-sm leading-relaxed">
          {items.map((item, idx) => (
            <li
              key={idx}
              style={{ paddingLeft: `${item.indent * 18}px` }}
              className="flex items-start gap-2 text-foreground"
            >
              {item.checked !== null ? (
                <span
                  aria-label={item.checked ? "Concluído" : "Pendente"}
                  className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                    item.checked
                      ? "border-accent bg-accent text-white dark:text-slate-950"
                      : "border-border bg-surface"
                  }`}
                >
                  {item.checked ? "✓" : ""}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/80"
                />
              )}
              <span
                className={
                  item.checked
                    ? "text-foreground-muted line-through"
                    : "text-foreground"
                }
              >
                {renderInlineMarkdown(item.text, `ul-${i}-${idx}`)}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Lista numerada
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: Array<{ indent: number; number: string; text: string }> = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const raw = lines[i];
        const indent = Math.min(
          Math.floor((raw.match(/^(\s*)/)?.[1].length ?? 0) / 2),
          4
        );
        const match = raw.match(/^\s*(\d+)\.\s+(.*)$/);
        items.push({
          indent,
          number: match?.[1] ?? "1",
          text: match?.[2] ?? raw.trim(),
        });
        i += 1;
      }

      elements.push(
        <ol key={`ol-${i}`} className="space-y-1.5 text-sm leading-relaxed">
          {items.map((item, idx) => (
            <li
              key={idx}
              style={{ paddingLeft: `${item.indent * 18}px` }}
              className="flex items-start gap-2 text-foreground"
            >
              <span className="mt-0.5 min-w-5 font-mono text-xs font-semibold text-accent">
                {item.number}.
              </span>
              <span>{renderInlineMarkdown(item.text, `ol-${i}-${idx}`)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Imagem isolada
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch && isSafeHref(imgMatch[2])) {
      elements.push(
        <a
          key={`img-${i}`}
          href={imgMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-3 py-2 text-xs font-medium text-accent hover:border-accent"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{imgMatch[1] || "Abrir imagem no Notion"}</span>
        </a>
      );
      i += 1;
      continue;
    }

    // Parágrafo comum (agrupa linhas contínuas que não iniciam outro bloco)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s|```|>|[-*]\s|\d+\.\s|---+$|\*\*\*+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    elements.push(
      <p
        key={`p-${i}`}
        className="text-sm leading-relaxed text-foreground sm:text-[15px]"
      >
        {renderInlineMarkdown(paraLines.join(" "), `p-${i}`)}
      </p>
    );
  }

  return <div className="space-y-3.5">{elements}</div>;
}

export function NotionSummaryDrawer({
  open,
  classItem,
  note,
  subject,
  syncing,
  feedback,
  onSync,
  onClose,
}: NotionSummaryDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open || !classItem || !note) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notion-summary-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-2xl">
        {/* Cabeçalho fixo */}
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: subject.color }}
                  aria-hidden="true"
                />
                <span className="font-mono font-semibold">{subject.code}</span>
                <span>·</span>
                <span className="truncate">{subject.name}</span>
              </div>
              <h2
                id="notion-summary-drawer-title"
                className="text-lg font-semibold leading-snug text-foreground"
              >
                {classItem.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar resumo"
              className="rounded-lg p-2 text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-foreground-muted">
              <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Última sincronização: {formatSyncDateTimePtBR(note.last_synced_at)}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncing}
                onClick={() => onSync(classItem.id)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
              >
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {syncing ? "Sincronizando…" : "Sincronizar"}
              </button>

              <a
                href={note.notion_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong dark:text-slate-950"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Abrir no Notion
              </a>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                feedback.type === "error"
                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                  : feedback.type === "success"
                    ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-surface-muted text-foreground-muted"
              }`}
            >
              {feedback.type === "success" && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>

        {/* Conteúdo Markdown */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {note.markdown_content.trim() ? (
            <article className="mx-auto max-w-prose">
              <MarkdownReader content={note.markdown_content} />
            </article>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted/35 px-6 py-12 text-center">
              <FileText
                className="h-8 w-8 text-foreground-muted/70"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-foreground">
                Resumo ainda vazio no MedHub
              </p>
              <p className="mt-1 max-w-sm text-xs text-foreground-muted">
                Abra a página no Notion para preencher ou colar o resumo da aula
                e depois toque em <strong>Sincronizar</strong> para ler por
                aqui.
              </p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
