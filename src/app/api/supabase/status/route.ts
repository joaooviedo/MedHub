import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_TIMEOUT_MS = 8_000;

interface SupabaseStatusCounts {
  semesters: number;
  subjects: number;
  subject_semesters: number;
  calendar_events: number;
}

interface SupabaseStatusResponse {
  connected: boolean;
  counts?: SupabaseStatusCounts;
  error?: string;
}

function formatSupabaseError(
  table: string,
  err: { code?: string; message?: string; details?: string; hint?: string },
  httpStatus?: number
): string {
  const code = err.code ?? "";
  const message = err.message ?? "Erro desconhecido ao consultar o Supabase.";
  const lower = `${code} ${message}`.toLowerCase();

  if (
    code === "42501" ||
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("permission denied") ||
    lower.includes("row-level security") ||
    lower.includes("rls") ||
    lower.includes("jwt")
  ) {
    const hintSuffix = err.hint ? ` (${err.hint})` : "";
    return `Erro de permissão/RLS no Supabase ao consultar '${table}' (${code || `HTTP ${httpStatus ?? 403}`}): ${message}${hintSuffix}`;
  }

  if (
    code === "42P01" ||
    code === "PGRST205" ||
    lower.includes("does not exist") ||
    lower.includes("could not find the table")
  ) {
    return `Tabela '${table}' não encontrada no Supabase (${code || "schema"}). Execute supabase/migrations/001_initial_schema.sql.`;
  }

  return `Erro ao consultar '${table}' no Supabase (${code || `HTTP ${httpStatus ?? 500}`}): ${message}`;
}

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!anonKey) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  if (missing.length > 0) {
    const body: SupabaseStatusResponse = {
      connected: false,
      error: `Variáveis de ambiente ausentes: ${missing.join(", ")}.`,
    };
    return NextResponse.json(body, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const supabase = createClient(url!, anonKey!, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        }),
    },
  });

  try {
    const [semestersRes, subjectsRes, subjectSemestersRes, calendarEventsRes] =
      await Promise.all([
        supabase.from("semesters").select("id", { count: "exact" }).limit(1),
        supabase.from("subjects").select("id", { count: "exact" }).limit(1),
        supabase
          .from("subject_semesters")
          .select("id", { count: "exact" })
          .limit(1),
        supabase
          .from("calendar_events")
          .select("id", { count: "exact" })
          .limit(1),
      ]);

    const checks = [
      { table: "semesters", res: semestersRes },
      { table: "subjects", res: subjectsRes },
      { table: "subject_semesters", res: subjectSemestersRes },
      { table: "calendar_events", res: calendarEventsRes },
    ];

    for (const { table, res } of checks) {
      if (res.error) {
        const body: SupabaseStatusResponse = {
          connected: false,
          error: formatSupabaseError(table, res.error, res.status),
        };
        return NextResponse.json(body, {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        });
      }
    }

    const counts: SupabaseStatusCounts = {
      semesters: semestersRes.count ?? 0,
      subjects: subjectsRes.count ?? 0,
      subject_semesters: subjectSemestersRes.count ?? 0,
      calendar_events: calendarEventsRes.count ?? 0,
    };

    const body: SupabaseStatusResponse = {
      connected: true,
      counts,
    };

    return NextResponse.json(body, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" ||
        err.name === "AbortError" ||
        err.message.toLowerCase().includes("timeout"));

    const body: SupabaseStatusResponse = {
      connected: false,
      error: isTimeout
        ? "Tempo limite de 8s excedido ao conectar ao Supabase."
        : err instanceof Error
          ? `Erro de conexão com o Supabase: ${err.message}`
          : "Erro inesperado ao consultar o Supabase.",
    };

    return NextResponse.json(body, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
