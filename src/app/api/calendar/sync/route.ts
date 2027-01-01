import { NextResponse } from "next/server";
import { z } from "zod";
import {
  syncEventsToGoogleCalendar,
  type SyncableCalendarEvent,
} from "@/lib/google-calendar";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { CalendarEventType, SemesterCode } from "@/lib/types";

export const maxDuration = 60;

const syncRequestSchema = z
  .object({
    semesterCode: z.enum(["2027.1", "2027.2"]).optional(),
    eventIds: z.array(z.string().uuid()).max(250).optional(),
  })
  .refine(
    (data) => Boolean(data.semesterCode) || Boolean(data.eventIds?.length),
    "Informe semesterCode ('2027.1' | '2027.2') ou eventIds."
  );

interface SupabaseCalendarEventRow {
  id: string;
  semester_id: string;
  subject_id: string | null;
  title: string;
  description: string | null;
  event_type: CalendarEventType;
  start_date: string;
  end_date: string;
  all_day: boolean;
  assessment_weight: string | null;
  google_event_id: string | null;
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser({ timeoutMs: 8_000 });
  if (!auth.ok) {
    return auth.response;
  }

  const { supabase } = auth;

  let parsedBody: z.infer<typeof syncRequestSchema>;
  try {
    const raw = await request.json();
    const parsed = syncRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            "Parâmetro inválido. Informe semesterCode ou eventIds.",
        },
        { status: 400 }
      );
    }
    parsedBody = parsed.data;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Corpo JSON inválido na requisição." },
      { status: 400 }
    );
  }

  const { semesterCode, eventIds } = parsedBody;

  // Carrega semestres e disciplinas para resolver semesterCode e [Nome da Disciplina]
  const [semestersRes, subjectsRes] = await Promise.all([
    supabase.from("semesters").select("id, code"),
    supabase.from("subjects").select("id, name"),
  ]);

  if (semestersRes.error) {
    return NextResponse.json(
      {
        ok: false,
        semesterCode: semesterCode ?? "2027.1",
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        total: 0,
        syncedAt: new Date().toISOString(),
        syncedEvents: [],
        error: `Falha ao consultar semestres no Supabase: ${semestersRes.error.message}`,
      },
      { status: 500 }
    );
  }

  const semesterCodeById = new Map<string, SemesterCode>();
  const semesterIdByCode = new Map<SemesterCode, string>();
  for (const row of (semestersRes.data ?? []) as Array<{
    id: string;
    code: SemesterCode;
  }>) {
    semesterCodeById.set(row.id, row.code);
    semesterIdByCode.set(row.code, row.id);
  }

  const subjectNameById = new Map<string, string>();
  for (const row of (subjectsRes.data ?? []) as Array<{
    id: string;
    name: string;
  }>) {
    subjectNameById.set(row.id, row.name);
  }

  let eventsQuery = supabase
    .from("calendar_events")
    .select(
      "id, semester_id, subject_id, title, description, event_type, start_date, end_date, all_day, assessment_weight, google_event_id"
    )
    .order("start_date", { ascending: true });

  if (eventIds && eventIds.length > 0) {
    eventsQuery = eventsQuery.in("id", eventIds);
  } else if (semesterCode) {
    const targetSemesterId = semesterIdByCode.get(semesterCode);
    if (!targetSemesterId) {
      return NextResponse.json(
        {
          ok: false,
          semesterCode,
          created: 0,
          updated: 0,
          skipped: 0,
          failed: 0,
          total: 0,
          syncedAt: new Date().toISOString(),
          syncedEvents: [],
          error: `Semestre ${semesterCode} não encontrado no Supabase.`,
        },
        { status: 500 }
      );
    }
    eventsQuery = eventsQuery.eq("semester_id", targetSemesterId);
  }

  const { data: dbEvents, error: eventsError } = await eventsQuery;

  if (eventsError) {
    return NextResponse.json(
      {
        ok: false,
        semesterCode: semesterCode ?? "2027.1",
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        total: 0,
        syncedAt: new Date().toISOString(),
        syncedEvents: [],
        error: `Falha ao carregar eventos do Supabase: ${eventsError.message}`,
      },
      { status: 500 }
    );
  }

  const rows = (dbEvents as SupabaseCalendarEventRow[]) ?? [];
  const resolvedSemesterCode: SemesterCode =
    semesterCode ??
    (rows[0] ? semesterCodeById.get(rows[0].semester_id) : undefined) ??
    "2027.1";

  const eventsToSync: SyncableCalendarEvent[] = rows.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description,
    event_type: e.event_type,
    start_date: e.start_date,
    end_date: e.end_date,
    all_day: e.all_day,
    semesterCode: semesterCodeById.get(e.semester_id) ?? resolvedSemesterCode,
    subject_id: e.subject_id,
    subjectName: e.subject_id ? (subjectNameById.get(e.subject_id) ?? null) : null,
    assessment_weight: e.assessment_weight,
    google_event_id: e.google_event_id,
  }));

  try {
    const result = await syncEventsToGoogleCalendar(eventsToSync, {
      onEventSynced: async ({ id, googleEventId, calendarId, syncedAt }) => {
        await supabase
          .from("calendar_events")
          .update({
            google_event_id: googleEventId,
            google_calendar_id: calendarId,
            last_calendar_sync_at: syncedAt,
          })
          .eq("id", id);
      },
    });

    const hasTotalFailure =
      result.failed > 0 &&
      result.created === 0 &&
      result.updated === 0 &&
      result.skipped === 0;

    return NextResponse.json(
      {
        ok: !hasTotalFailure,
        semesterCode: resolvedSemesterCode,
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        failed: result.failed,
        total: result.total,
        syncedAt: result.syncedAt,
        syncedEvents: result.syncedEvents,
        ...(result.errors.length > 0
          ? {
              errors: result.errors,
              error: result.errors[0],
            }
          : {}),
      },
      {
        status: hasTotalFailure ? 500 : 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Não foi possível sincronizar eventos com o Google Agenda.";
    return NextResponse.json(
      {
        ok: false,
        semesterCode: resolvedSemesterCode,
        created: 0,
        updated: 0,
        skipped: 0,
        failed: eventsToSync.length,
        total: eventsToSync.length,
        syncedAt: new Date().toISOString(),
        syncedEvents: [],
        error: message,
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
