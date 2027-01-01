import { NextResponse } from "next/server";
import { z } from "zod";
import {
  syncEventsToGoogleCalendar,
  type SyncableCalendarEvent,
} from "@/lib/google-calendar";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { CalendarEventType, SemesterCode } from "@/lib/types";

export const maxDuration = 60;

const syncRequestSchema = z.object({
  semesterCode: z.enum(["2027.1", "2027.2"]),
});

interface SupabaseCalendarEventRow {
  id: string;
  title: string;
  description: string | null;
  event_type: CalendarEventType;
  start_date: string;
  end_date: string;
  all_day: boolean;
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
            "Parâmetro inválido. Informe semesterCode como '2027.1' ou '2027.2'.",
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

  const semesterCode: SemesterCode = parsedBody.semesterCode;

  const { data: semesterRow, error: semesterError } = await supabase
    .from("semesters")
    .select("id")
    .eq("code", semesterCode)
    .maybeSingle();

  if (semesterError || !semesterRow?.id) {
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
        error:
          semesterError?.message ??
          `Semestre ${semesterCode} não encontrado no Supabase.`,
      },
      { status: 500 }
    );
  }

  const { data: dbEvents, error: eventsError } = await supabase
    .from("calendar_events")
    .select(
      "id, title, description, event_type, start_date, end_date, all_day, google_event_id"
    )
    .eq("semester_id", semesterRow.id)
    .order("start_date", { ascending: true });

  if (eventsError) {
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
        error: `Falha ao carregar eventos do Supabase: ${eventsError.message}`,
      },
      { status: 500 }
    );
  }

  const eventsToSync: SyncableCalendarEvent[] = (
    (dbEvents as SupabaseCalendarEventRow[]) ?? []
  ).map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description,
    event_type: e.event_type,
    start_date: e.start_date,
    end_date: e.end_date,
    all_day: e.all_day,
    semesterCode,
    google_event_id: e.google_event_id,
  }));

  try {
    const result = await syncEventsToGoogleCalendar(eventsToSync, {
      // Persiste google_event_id e last_calendar_sync_at incrementalmente a cada evento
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
        semesterCode,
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
        semesterCode,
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
