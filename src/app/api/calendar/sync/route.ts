import { NextResponse } from "next/server";
import { z } from "zod";
import {
  syncEventsToGoogleCalendar,
  type SyncableCalendarEvent,
} from "@/lib/google-calendar";
import { MOCK_CALENDAR_EVENTS, SEMESTER_IDS } from "@/lib/mock-data";
import { getSupabaseServerClient } from "@/lib/supabase/server";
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
  const supabase = getSupabaseServerClient();

  let eventsToSync: SyncableCalendarEvent[] = [];

  if (supabase) {
    const { data: semesterRow, error: semesterError } = await supabase
      .from("semesters")
      .select("id")
      .eq("code", semesterCode)
      .maybeSingle();

    if (!semesterError && semesterRow?.id) {
      const { data: dbEvents, error: eventsError } = await supabase
        .from("calendar_events")
        .select(
          "id, title, description, event_type, start_date, end_date, all_day"
        )
        .eq("semester_id", semesterRow.id)
        .order("start_date", { ascending: true });

      if (!eventsError && dbEvents && dbEvents.length > 0) {
        eventsToSync = (dbEvents as SupabaseCalendarEventRow[]).map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          event_type: e.event_type,
          start_date: e.start_date,
          end_date: e.end_date,
          all_day: e.all_day,
          semesterCode,
        }));
      }
    }
  }

  // Fallback para o espelho oficial do seed 2027 quando Supabase não está configurado ou vazio
  if (eventsToSync.length === 0) {
    const targetSemesterId = SEMESTER_IDS[semesterCode];
    eventsToSync = MOCK_CALENDAR_EVENTS.filter(
      (event) => event.semester_id === targetSemesterId
    ).map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      event_type: event.event_type,
      start_date: event.start_date,
      end_date: event.end_date,
      all_day: event.all_day,
      semesterCode,
    }));
  }

  try {
    const result = await syncEventsToGoogleCalendar(eventsToSync);

    // Atualiza os metadados de sincronização no Supabase quando disponível
    if (supabase && result.syncedEvents.length > 0) {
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
