"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Database,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type {
  GoogleCalendarStatusResponse,
  NotionStatusResponse,
} from "@/lib/types";

interface SupabaseStatusResponse {
  connected: boolean;
  userEmail?: string | null;
  counts?: {
    semesters: number;
    subjects: number;
    subject_semesters: number;
    calendar_events: number;
  };
  error?: string;
}

type ServiceState =
  | { kind: "loading" }
  | { kind: "connected"; detail: string }
  | { kind: "unconfigured"; detail: string }
  | { kind: "error"; detail: string };

async function fetchIntegrationStatuses(): Promise<{
  supabase: ServiceState;
  calendar: ServiceState;
  notion: ServiceState;
}> {
  const [supaRes, calRes, notionRes] = await Promise.allSettled([
    fetch("/api/supabase/status", { cache: "no-store" }),
    fetch("/api/calendar/status", { cache: "no-store" }),
    fetch("/api/notion/status", { cache: "no-store" }),
  ]);

  let supabase: ServiceState = {
    kind: "error",
    detail: "Indisponível no momento",
  };

  if (supaRes.status === "fulfilled" && supaRes.value.ok) {
    try {
      const body = (await supaRes.value.json()) as SupabaseStatusResponse;
      if (body.connected) {
        const subjectsCount = body.counts?.subjects ?? 0;
        supabase = {
          kind: "connected",
          detail:
            subjectsCount > 0
              ? `${subjectsCount} disciplinas sincronizadas`
              : "Banco online",
        };
      } else {
        supabase = {
          kind: "error",
          detail: body.error ?? "Sem conexão com o banco",
        };
      }
    } catch {
      supabase = {
        kind: "error",
        detail: "Resposta inválida do Supabase",
      };
    }
  }

  let calendar: ServiceState = {
    kind: "error",
    detail: "Indisponível no momento",
  };

  if (calRes.status === "fulfilled" && calRes.value.ok) {
    try {
      const body = (await calRes.value.json()) as GoogleCalendarStatusResponse;
      if (body.connected) {
        calendar = {
          kind: "connected",
          detail: body.calendarName?.trim() || "Agenda conectada",
        };
      } else if (body.configured === false) {
        calendar = {
          kind: "unconfigured",
          detail: "Não configurado",
        };
      } else {
        calendar = {
          kind: "error",
          detail: body.error ?? "Erro na autenticação",
        };
      }
    } catch {
      calendar = {
        kind: "error",
        detail: "Resposta inválida da agenda",
      };
    }
  }

  let notion: ServiceState = {
    kind: "error",
    detail: "Indisponível no momento",
  };

  if (notionRes.status === "fulfilled" && notionRes.value.ok) {
    try {
      const body = (await notionRes.value.json()) as NotionStatusResponse;
      if (body.connected) {
        notion = {
          kind: "connected",
          detail: body.databaseTitle?.trim() || "Database conectada",
        };
      } else if (body.configured === false) {
        notion = {
          kind: "unconfigured",
          detail: "Não configurado",
        };
      } else {
        notion = {
          kind: "error",
          detail: body.error ?? "Erro ao consultar database",
        };
      }
    } catch {
      notion = {
        kind: "error",
        detail: "Resposta inválida do Notion",
      };
    }
  }

  return { supabase, calendar, notion };
}

export function IntegrationsStatusCard() {
  const [supabaseState, setSupabaseState] = useState<ServiceState>({
    kind: "loading",
  });
  const [calendarState, setCalendarState] = useState<ServiceState>({
    kind: "loading",
  });
  const [notionState, setNotionState] = useState<ServiceState>({
    kind: "loading",
  });
  const [refreshing, setRefreshing] = useState(false);

  const applyStatuses = useCallback(
    (result: {
      supabase: ServiceState;
      calendar: ServiceState;
      notion: ServiceState;
    }) => {
      setSupabaseState(result.supabase);
      setCalendarState(result.calendar);
      setNotionState(result.notion);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    void fetchIntegrationStatuses().then((result) => {
      if (!cancelled) {
        applyStatuses(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyStatuses]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await fetchIntegrationStatuses();
      applyStatuses(result);
    } finally {
      setRefreshing(false);
    }
  }, [applyStatuses]);

  const items: Array<{
    id: string;
    name: string;
    icon: typeof Database;
    state: ServiceState;
  }> = [
    {
      id: "supabase",
      name: "Supabase",
      icon: Database,
      state: supabaseState,
    },
    {
      id: "google-calendar",
      name: "Google Agenda",
      icon: Calendar,
      state: calendarState,
    },
    {
      id: "notion",
      name: "Notion",
      icon: FileText,
      state: notionState,
    },
  ];

  return (
    <section
      aria-label="Status das integrações"
      className="rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Status das Integrações
          </h2>
          <p className="text-xs text-foreground-muted">
            Conectividade em tempo real com banco, agenda e base de resumos
          </p>
        </div>

        <button
          id="refresh-integrations-status"
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-muted/50 px-3 py-1 text-xs font-semibold text-foreground-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Verificar
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {items.map(({ id, name, icon: Icon, state }) => {
          const badgeClass =
            state.kind === "connected"
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70"
              : state.kind === "loading"
                ? "bg-surface-muted text-foreground-muted ring-border"
                : state.kind === "unconfigured"
                  ? "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70"
                  : "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70";

          const statusLabel =
            state.kind === "connected"
              ? "Conectado"
              : state.kind === "loading"
                ? "Verificando…"
                : state.kind === "unconfigured"
                  ? "Pendente"
                  : "Atenção";

          return (
            <div
              key={id}
              className="flex items-start justify-between gap-2.5 rounded-xl border border-border/80 bg-surface-muted/35 p-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5">
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-foreground">
                    {name}
                  </span>
                </div>
                <p
                  className="truncate text-[11px] text-foreground-muted"
                  title={state.kind === "loading" ? undefined : state.detail}
                >
                  {state.kind === "loading"
                    ? "Consultando serviço…"
                    : state.detail}
                </p>
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ${badgeClass}`}
              >
                {state.kind === "loading" ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : state.kind === "connected" ? (
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                )}
                {statusLabel}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
