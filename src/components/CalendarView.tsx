"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  CloudOff,
  Filter,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useMedHub } from "@/lib/medhub-store";
import {
  EVENT_TYPE_META,
  formatDateRangePtBR,
  getMonthFromIsoDate,
  getSemesterCodeById,
  MONTH_NAMES_PT,
  SEMESTER_IDS,
} from "@/lib/mock-data";
import type {
  CalendarEventType,
  GoogleCalendarStatusResponse,
  GoogleCalendarStatusStep,
  GoogleCalendarSyncResponse,
  SemesterCode,
} from "@/lib/types";

const STATUS_FETCH_TIMEOUT_MS = 10_000;

const STEP_LABELS: Record<GoogleCalendarStatusStep, string> = {
  env: "Variáveis de ambiente ausentes",
  key_format: "Formato da chave privada",
  auth: "Autenticação / rede (OAuth)",
  calendar_api: "Acesso à agenda (API)",
};

type CalendarTypeFilter = "todos" | "provas_trabalhos" | CalendarEventType;

const ASSESSMENT_EVENT_TYPES = new Set<CalendarEventType>([
  "prova",
  "trabalho",
  "seminario",
]);

const EVENT_TYPE_OPTIONS: Array<{
  value: CalendarTypeFilter;
  label: string;
}> = [
  { value: "todos", label: "Todos os tipos" },
  { value: "provas_trabalhos", label: "Provas e Trabalhos" },
  { value: "prova", label: "Prova" },
  { value: "trabalho", label: "Trabalho" },
  { value: "seminario", label: "Seminário" },
  { value: "marco", label: "Marco Letivo" },
  { value: "matricula", label: "Matrícula" },
  { value: "feriado", label: "Feriado" },
  { value: "nao_letivo", label: "Não Letivo" },
  { value: "exame", label: "Exame Final" },
  { value: "recesso", label: "Recesso" },
  { value: "evento", label: "Evento UFCSPA" },
];

export function CalendarView() {
  const {
    data,
    activeSemesterCode,
    setActiveSemesterCode,
    markEventsSynced,
  } = useMedHub();

  const [semesterFilter, setSemesterFilter] = useState<"todos" | SemesterCode>(
    "todos"
  );
  const [monthFilter, setMonthFilter] = useState<number | "todos">("todos");
  const [typeFilter, setTypeFilter] = useState<CalendarTypeFilter>("todos");

  // Status da integração com Google Agenda
  const [calendarStatus, setCalendarStatus] =
    useState<GoogleCalendarStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [checkNonce, setCheckNonce] = useState(0);

  // Estado da sincronização
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    kind: "success" | "warning" | "error";
    title: string;
    detail: string;
    counts?: {
      created: number;
      updated: number;
      skipped: number;
      failed: number;
    };
  } | null>(null);

  useEffect(() => {
    let disposed = false;
    let timedOut = false;
    const controller = new AbortController();

    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, STATUS_FETCH_TIMEOUT_MS);

    async function checkStatus() {
      try {
        const response = await fetch("/api/calendar/status", {
          cache: "no-store",
          signal: controller.signal,
        });

        const rawText = await response.text();
        let parsed: GoogleCalendarStatusResponse | null = null;
        try {
          parsed = JSON.parse(rawText) as GoogleCalendarStatusResponse;
        } catch {
          parsed = null;
        }

        if (disposed) return;

        if (!parsed || typeof parsed.connected !== "boolean") {
          setCalendarStatus({
            connected: false,
            configured: false,
            step: "calendar_api",
            error: `Resposta inesperada do servidor (HTTP ${response.status}).`,
          });
          return;
        }

        setCalendarStatus(parsed);
      } catch (err) {
        if (disposed) return;

        const isAbort =
          timedOut ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError");

        setCalendarStatus({
          connected: false,
          configured: false,
          step: "auth",
          error: isAbort
            ? "Tempo limite de 10s excedido ao consultar /api/calendar/status. Verifique se o servidor está respondendo ou se há bloqueio de rede."
            : "Não foi possível conectar ao servidor para verificar o Google Agenda.",
        });
      } finally {
        window.clearTimeout(timeoutId);
        if (!disposed) {
          setStatusLoading(false);
        }
      }
    }

    void checkStatus();

    return () => {
      disposed = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [checkNonce]);

  const handleRetryStatus = () => {
    setStatusLoading(true);
    setCheckNonce((prev) => prev + 1);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncFeedback(null);
    try {
      const response = await fetch("/api/calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semesterCode: activeSemesterCode }),
      });

      const json = (await response.json()) as GoogleCalendarSyncResponse;

      if (json.syncedEvents?.length) {
        markEventsSynced(json.syncedEvents, json.syncedAt);
      }

      const counts = {
        created: json.created ?? 0,
        updated: json.updated ?? 0,
        skipped: json.skipped ?? 0,
        failed: json.failed ?? 0,
      };

      if (!response.ok || !json.ok) {
        setSyncFeedback({
          kind: "error",
          title: "Falha ao sincronizar com Google Agenda",
          detail:
            json.error ??
            "Verifique se as credenciais da Service Account e permissões da agenda estão corretas.",
          counts,
        });
        return;
      }

      const summaryParts = [
        `${counts.created} criado(s)`,
        `${counts.updated} atualizado(s)`,
        `${counts.skipped} já sincronizado(s)`,
        `${counts.failed} com falha`,
      ];

      if (counts.failed > 0) {
        setSyncFeedback({
          kind: "warning",
          title: `Sincronização parcial de ${activeSemesterCode.replace(".", "/")}`,
          detail: `${summaryParts.join(" · ")}. Os eventos já enviados foram salvos — clique novamente para concluir os pendentes.${json.error ? ` Detalhe: ${json.error}` : ""}`,
          counts,
        });
        return;
      }

      setSyncFeedback({
        kind: "success",
        title: `Sincronização de ${activeSemesterCode.replace(".", "/")} concluída`,
        detail: `${summaryParts.join(" · ")} (total: ${json.total} eventos).`,
        counts,
      });
    } catch {
      setSyncFeedback({
        kind: "error",
        title: "Erro de rede ao sincronizar",
        detail:
          "Não foi possível conectar à rota /api/calendar/sync. Tente novamente.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const subjectById = useMemo(
    () => new Map(data.subjects.map((s) => [s.id, s])),
    [data.subjects]
  );

  const filteredEvents = useMemo(() => {
    return data.calendarEvents
      .filter((event) => {
        if (semesterFilter !== "todos") {
          const targetId =
            data.semesters.find((s) => s.code === semesterFilter)?.id ??
            SEMESTER_IDS[semesterFilter];
          if (event.semester_id !== targetId) return false;
        }
        if (monthFilter !== "todos") {
          if (getMonthFromIsoDate(event.start_date) !== monthFilter) {
            return false;
          }
        }
        if (typeFilter === "provas_trabalhos") {
          if (!ASSESSMENT_EVENT_TYPES.has(event.event_type)) {
            return false;
          }
        } else if (typeFilter !== "todos" && event.event_type !== typeFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [
    data.calendarEvents,
    data.semesters,
    semesterFilter,
    monthFilter,
    typeFilter,
  ]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<number, typeof filteredEvents>();
    for (const event of filteredEvents) {
      const m = getMonthFromIsoDate(event.start_date);
      const list = map.get(m) ?? [];
      list.push(event);
      map.set(m, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredEvents]);

  const semesterEventCount = useMemo(() => {
    const targetId =
      data.semesters.find((s) => s.code === activeSemesterCode)?.id ??
      SEMESTER_IDS[activeSemesterCode];
    return data.calendarEvents.filter((e) => e.semester_id === targetId).length;
  }, [data.calendarEvents, data.semesters, activeSemesterCode]);

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho + Integração Google Agenda */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-6 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-accent">
            Calendário Institucional UFCSPA · 2027
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Calendário Acadêmico 2027
          </h1>
          <p className="text-sm text-foreground-muted">
            Marcos letivos, matrículas, feriados, dias não letivos, jogos da
            Copa em Porto Alegre e exames finais dos dois semestres.
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-muted/45 p-4 lg:min-w-[340px] lg:max-w-[380px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Google Agenda (Service Account)
            </span>
            <button
              id="refresh-google-status"
              type="button"
              onClick={handleRetryStatus}
              disabled={statusLoading}
              aria-label="Atualizar status do Google Agenda"
              className="rounded-lg p-1 text-foreground-muted transition-colors hover:bg-surface hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${statusLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Badge de status da conexão */}
          <div className="flex flex-wrap items-center gap-2">
            {statusLoading ? (
              <span
                id="google-calendar-status-badge"
                className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-foreground-muted ring-1 ring-border"
              >
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
                Verificando conexão…
              </span>
            ) : calendarStatus?.connected ? (
              <span
                id="google-calendar-status-badge"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800/70"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Conectado · {calendarStatus.calendarName ?? "Google Agenda"}
              </span>
            ) : (
              <span
                id="google-calendar-status-badge"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800/70"
              >
                <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                {calendarStatus?.step
                  ? STEP_LABELS[calendarStatus.step]
                  : "Desconectado"}
              </span>
            )}
          </div>

          {!statusLoading && calendarStatus && !calendarStatus.connected && (
            <div className="space-y-2 rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
              <p>
                {calendarStatus.error ??
                  "Não foi possível conectar à agenda configurada."}
              </p>
              <button
                id="retry-google-status-btn"
                type="button"
                onClick={handleRetryStatus}
                className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2.5 py-1 text-[11px] font-semibold text-foreground ring-1 ring-border transition-colors hover:bg-surface-muted"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Testar novamente
              </button>
            </div>
          )}

          <button
            id="sync-google-calendar-btn"
            type="button"
            disabled={syncing || statusLoading || !calendarStatus?.connected}
            onClick={() => void handleSync()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-55 dark:text-slate-950"
          >
            {syncing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Sincronizando {activeSemesterCode.replace(".", "/")}…
              </>
            ) : (
              <>
                <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                Sincronizar {activeSemesterCode.replace(".", "/")} (
                {semesterEventCount} eventos) com Google Agenda
              </>
            )}
          </button>
        </div>
      </section>

      {/* Feedback da sincronização */}
      {syncFeedback && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            syncFeedback.kind === "success"
              ? "border-emerald-300 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
              : syncFeedback.kind === "warning"
                ? "border-amber-300 bg-amber-50/80 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                : "border-rose-300 bg-rose-50/80 text-rose-950 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-100"
          }`}
        >
          {syncFeedback.kind === "success" ? (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                syncFeedback.kind === "warning"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
              aria-hidden="true"
            />
          )}
          <div className="space-y-1.5">
            <p className="font-semibold">{syncFeedback.title}</p>
            <p className="text-xs opacity-90">{syncFeedback.detail}</p>
            {syncFeedback.counts && (
              <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[11px]">
                <span className="rounded-md bg-surface/80 px-2 py-0.5 font-semibold text-foreground ring-1 ring-border/70">
                  Criados: {syncFeedback.counts.created}
                </span>
                <span className="rounded-md bg-surface/80 px-2 py-0.5 font-semibold text-foreground ring-1 ring-border/70">
                  Atualizados: {syncFeedback.counts.updated}
                </span>
                <span className="rounded-md bg-surface/80 px-2 py-0.5 font-semibold text-foreground ring-1 ring-border/70">
                  Inalterados: {syncFeedback.counts.skipped}
                </span>
                <span className="rounded-md bg-surface/80 px-2 py-0.5 font-semibold text-foreground ring-1 ring-border/70">
                  Falhas: {syncFeedback.counts.failed}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filtros */}
      <section
        aria-label="Filtros do calendário"
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground-muted">
            <Filter className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Filtrar eventos ({filteredEvents.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro de semestre */}
            <div className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5 text-xs">
              {(
                [
                  { value: "todos", label: "Todo 2027" },
                  { value: "2027.1", label: "2027/1" },
                  { value: "2027.2", label: "2027/2" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSemesterFilter(opt.value);
                    if (opt.value !== "todos") {
                      setActiveSemesterCode(opt.value);
                    }
                  }}
                  className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    semesterFilter === opt.value
                      ? "bg-surface text-accent shadow-xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Filtro de mês */}
            <select
              id="filter-month"
              aria-label="Filtrar por mês"
              value={monthFilter === "todos" ? "todos" : String(monthFilter)}
              onChange={(e) =>
                setMonthFilter(
                  e.target.value === "todos" ? "todos" : Number(e.target.value)
                )
              }
              className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground focus:border-accent focus:outline-none"
            >
              <option value="todos">Todos os meses</option>
              {Object.entries(MONTH_NAMES_PT).map(([num, name]) => (
                <option key={num} value={num}>
                  {name} 2027
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pills de tipo de evento */}
        <div className="flex flex-wrap gap-1.5">
          {EVENT_TYPE_OPTIONS.map((opt) => {
            const active = typeFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-accent text-white dark:text-slate-950"
                    : "bg-surface-muted text-foreground-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Lista de eventos agrupada por mês */}
      {groupedByMonth.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
          <CalendarDays
            className="h-8 w-8 text-foreground-muted/70"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-semibold text-foreground">
            Nenhum evento corresponde aos filtros selecionados
          </p>
          <button
            type="button"
            onClick={() => {
              setSemesterFilter("todos");
              setMonthFilter("todos");
              setTypeFilter("todos");
            }}
            className="mt-3 rounded-lg bg-accent-soft px-3.5 py-1.5 text-xs font-semibold text-accent hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByMonth.map(([monthNumber, events]) => (
            <section key={monthNumber} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-foreground-muted">
                  {MONTH_NAMES_PT[monthNumber]} 2027
                </h2>
                <span className="font-mono text-xs text-foreground-muted">
                  {events.length}{" "}
                  {events.length === 1 ? "evento" : "eventos"}
                </span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-xs">
                <ul className="divide-y divide-border/80">
                  {events.map((event) => {
                    const meta = EVENT_TYPE_META[event.event_type];
                    const semCode = getSemesterCodeById(
                      event.semester_id,
                      data.semesters
                    );
                    const linkedSubject = event.subject_id
                      ? subjectById.get(event.subject_id)
                      : undefined;

                    return (
                      <li
                        key={event.id}
                        className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-surface-muted/35 sm:flex-row sm:items-center sm:px-5"
                      >
                        <div className="flex items-start gap-3.5">
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
                            aria-hidden="true"
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-foreground">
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
                              <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground-muted">
                                {semCode.replace(".", "/")}
                              </span>
                              {linkedSubject && (
                                <Link
                                  href={`/materias/${linkedSubject.id}`}
                                  className="inline-flex items-center gap-1.5 rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground ring-1 ring-border transition-colors hover:border-accent hover:text-accent"
                                >
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor: linkedSubject.color,
                                    }}
                                  />
                                  <span>{linkedSubject.name}</span>
                                </Link>
                              )}
                              {event.assessment_weight && (
                                <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground-muted">
                                  Peso: {event.assessment_weight}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-foreground">
                              {event.title}
                            </h3>
                            {event.description && (
                              <p className="text-xs leading-relaxed text-foreground-muted">
                                {event.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {event.google_event_id && (
                          <span className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-200 sm:self-center dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
                            <CheckCircle2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            Sincronizado
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
