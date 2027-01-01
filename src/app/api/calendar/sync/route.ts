import { NextResponse } from "next/server";
import { z } from "zod";
import {
  syncEventsToGoogleCalendar,
  type SyncableCalendarEvent,
} from "@/lib/google-calendar";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type { CalendarEventType, SemesterCode } from "@/lib/types";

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
      "id, title, description, event_type, start_date, end_date, all_day"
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
  }));

  try {
    const result = await syncEventsToGoogleCalendar(eventsToSync);

    if (result.syncedEvents.length > 0) {
      await Promise.all(
        result.syncedEvents.map((item) =>
          supabase
            .from("calendar_events")
            .update({
              google_event_id: item.googleEventId,
              google_calendar_id: result.calendarId,
              last_calendar_sync_at: result.syncedAt,
            })
            .eq("id", item.id)
        )
      );
    }

    return NextResponse.json(
      {
        ok: true,
        semesterCode,
        created: result.created,
        updated: result.updated,
        total: result.total,
        syncedAt: result.syncedAt,
        syncedEvents: result.syncedEvents,
      },
      { status: 200 }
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
        total: 0,
        syncedAt: new Date().toISOString(),
        syncedEvents: [],
        error: message,
      },
      { status: 500 }
    );
  }
}
