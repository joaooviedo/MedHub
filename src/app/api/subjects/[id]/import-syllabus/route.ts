import { NextResponse } from "next/server";
import {
  syncEventsToGoogleCalendar,
  type SyncableCalendarEvent,
} from "@/lib/google-calendar";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  syllabusImportRequestSchema,
  type SyllabusImportApiResponse,
  type SyllabusImportTopicNode,
} from "@/lib/syllabus-import";
import type { SemesterCode } from "@/lib/types";

export const maxDuration = 60;

function normalizeKey(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function buildImportSummary(
  counts: NonNullable<SyllabusImportApiResponse["counts"]>,
  googleSync: SyllabusImportApiResponse["googleSync"]
): string {
  const parts: string[] = [];
  if (counts.topics > 0) {
    parts.push(`${counts.topics} ${counts.topics === 1 ? "tema" : "temas"}`);
  }
  if (counts.classes > 0) {
    parts.push(`${counts.classes} ${counts.classes === 1 ? "aula" : "aulas"}`);
  }
  if (counts.provas > 0) {
    parts.push(`${counts.provas} ${counts.provas === 1 ? "prova" : "provas"}`);
  }
  if (counts.trabalhos > 0) {
    parts.push(
      `${counts.trabalhos} ${counts.trabalhos === 1 ? "trabalho" : "trabalhos"}`
    );
  }
  if (counts.seminarios > 0) {
    parts.push(
      `${counts.seminarios} ${counts.seminarios === 1 ? "seminário" : "seminários"}`
    );
  }

  let base =
    parts.length === 0
      ? "Importação concluída"
      : parts.length === 1
        ? `${parts[0]} salvos`
        : `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]} salvos`;

  if (googleSync && googleSync.total > 0) {
    const sent = googleSync.created + googleSync.updated + googleSync.skipped;
    if (googleSync.failed > 0) {
      base += ` — ${sent} de ${googleSync.total} enviados ao Google Agenda (${googleSync.failed} com falha)`;
    } else {
      base += ` — ${sent} ${sent === 1 ? "enviado" : "enviados"} ao Google Agenda`;
    }
  }

  return base;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser({ timeoutMs: 8_000 });
  if (!auth.ok) {
    return auth.response;
  }

  const { supabase } = auth;
  const { id: subjectId } = await context.params;

  let payload: ReturnType<typeof syllabusImportRequestSchema.parse>;
  try {
    const raw = await request.json();
    const parsed = syllabusImportRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            "Dados do plano de ensino inválidos.",
        },
        { status: 400 }
      );
    }
    payload = parsed.data;
  } catch {
    return NextResponse.json(
      { ok: false, error: "JSON inválido no corpo da requisição." },
      { status: 400 }
    );
  }

  // Valida disciplina e resolve semestres vinculados
  const [subjectRes, linksRes, semestersRes, existingTopicsRes] =
    await Promise.all([
      supabase
        .from("subjects")
        .select("id, name, shift, periodicity")
        .eq("id", subjectId)
        .maybeSingle(),
      supabase
        .from("subject_semesters")
        .select("semester_id")
        .eq("subject_id", subjectId),
      supabase.from("semesters").select("id, code"),
      supabase
        .from("syllabus_topics")
        .select("id, title, sort_order")
        .eq("subject_id", subjectId),
    ]);

  if (subjectRes.error || !subjectRes.data) {
    return NextResponse.json(
      {
        ok: false,
        error:
          subjectRes.error?.message ??
          "Disciplina não encontrada no Supabase.",
      },
      { status: 404 }
    );
  }

  const subject = subjectRes.data as {
    id: string;
    name: string;
    shift: "manha" | "tarde";
    periodicity: "semestral" | "anual";
  };

  const semesterIdByCode = new Map<SemesterCode, string>();
  const semesterCodeById = new Map<string, SemesterCode>();
  for (const row of (semestersRes.data ?? []) as Array<{
    id: string;
    code: SemesterCode;
  }>) {
    semesterIdByCode.set(row.code, row.id);
    semesterCodeById.set(row.id, row.code);
  }

  const linkedSemesterIds = (
    (linksRes.data ?? []) as Array<{ semester_id: string }>
  ).map((r) => r.semester_id);
  const primarySemesterId =
    linkedSemesterIds[0] ?? semesterIdByCode.get("2027.1");

  if (!primarySemesterId) {
    return NextResponse.json(
      { ok: false, error: "Nenhum semestre encontrado no Supabase." },
      { status: 500 }
    );
  }

  // Mapa de título normalizado -> syllabus_topic.id (inclui temas já existentes)
  const topicIdByKey = new Map<string, string>();
  let nextSortOrder = 0;
  for (const existing of (existingTopicsRes.data ?? []) as Array<{
    id: string;
    title: string;
    sort_order: number;
  }>) {
    topicIdByKey.set(normalizeKey(existing.title), existing.id);
    if (existing.sort_order >= nextSortOrder) {
      nextSortOrder = existing.sort_order + 1;
    }
  }

  // 1. Insere syllabus_topics preservando a hierarquia (parent_id)
  let insertedTopicsCount = 0;

  async function insertTopicTree(
    nodes: SyllabusImportTopicNode[],
    parentId: string | null
  ): Promise<void> {
    for (const node of nodes) {
      const sortOrder = nextSortOrder;
      nextSortOrder += 1;

      const { data: inserted, error } = await supabase
        .from("syllabus_topics")
        .insert({
          subject_id: subject.id,
          parent_id: parentId,
          code: node.code?.trim() || null,
          title: node.title.trim(),
          sort_order: sortOrder,
          mastery_status: "nao_iniciado",
        })
        .select("id, title")
        .single();

      if (error || !inserted) {
        throw new Error(
          `Erro ao salvar tema "${node.title}": ${error?.message ?? "falha no insert"}`
        );
      }

      insertedTopicsCount += 1;
      topicIdByKey.set(normalizeKey(inserted.title as string), inserted.id as string);

      if (node.children?.length) {
        await insertTopicTree(node.children, inserted.id as string);
      }
    }
  }

  try {
    if (payload.topics.length > 0) {
      await insertTopicTree(payload.topics, null);
    }

    // 2. Insere classes e vínculos N:N em class_topics
    let insertedClassesCount = 0;
    const defaultTime = subject.shift === "manha" ? "08:00" : "14:10";

    for (const cls of payload.classes) {
      const timeStr = cls.time?.trim() || defaultTime;
      const scheduledAt = new Date(`${cls.date}T${timeStr}:00-03:00`).toISOString();

      const { data: insertedClass, error: classErr } = await supabase
        .from("classes")
        .insert({
          subject_id: subject.id,
          title: cls.title.trim(),
          scheduled_at: scheduledAt,
          duration_minutes: cls.duration_minutes ?? 100,
          class_type: cls.class_type ?? "teorica",
          status: "planejada",
        })
        .select("id")
        .single();

      if (classErr || !insertedClass) {
        throw new Error(
          `Erro ao salvar aula "${cls.title}": ${classErr?.message ?? "falha no insert"}`
        );
      }

      insertedClassesCount += 1;

      if (cls.topic_titles?.length) {
        const matchedTopicIds = new Set<string>();
        for (const tTitle of cls.topic_titles) {
          const matched = topicIdByKey.get(normalizeKey(tTitle));
          if (matched) matchedTopicIds.add(matched);
        }

        if (matchedTopicIds.size > 0) {
          const rows = Array.from(matchedTopicIds).map((topicId) => ({
            class_id: insertedClass.id as string,
            syllabus_topic_id: topicId,
          }));
          const { error: linkErr } = await supabase
            .from("class_topics")
            .upsert(rows, { onConflict: "class_id,syllabus_topic_id" });
          if (linkErr) {
            throw new Error(
              `Erro ao vincular temas na aula "${cls.title}": ${linkErr.message}`
            );
          }
        }
      }
    }

    // 3. Insere calendar_events (provas, trabalhos, seminários) com source = 'plano_de_ensino'
    let provas = 0;
    let trabalhos = 0;
    let seminarios = 0;
    const createdEventIds: string[] = [];
    const selectedEventsForGoogle: SyncableCalendarEvent[] = [];

    for (const item of payload.important_dates) {
      let resolvedSemesterId = primarySemesterId;

      if (item.semester_code) {
        resolvedSemesterId =
          semesterIdByCode.get(item.semester_code) ?? primarySemesterId;
      } else if (subject.periodicity === "anual") {
        // Infere semestre para matéria anual quando não especificado explicitamente
        const inferredCode: SemesterCode =
          item.start_date >= "2027-07-15" ? "2027.2" : "2027.1";
        resolvedSemesterId =
          semesterIdByCode.get(inferredCode) ?? primarySemesterId;
      }

      const endDate = item.end_date?.trim() || item.start_date;

      const { data: insertedEvent, error: eventErr } = await supabase
        .from("calendar_events")
        .insert({
          semester_id: resolvedSemesterId,
          subject_id: subject.id,
          title: item.title.trim(),
          description: item.description?.trim() || null,
          event_type: item.event_type,
          start_date: item.start_date,
          end_date: endDate,
          all_day: true,
          source: "plano_de_ensino",
          assessment_weight: item.assessment_weight?.trim() || null,
        })
        .select(
          "id, semester_id, subject_id, title, description, event_type, start_date, end_date, all_day, assessment_weight"
        )
        .single();

      if (eventErr || !insertedEvent) {
        throw new Error(
          `Erro ao salvar evento "${item.title}": ${eventErr?.message ?? "falha no insert"}`
        );
      }

      if (item.event_type === "prova") provas += 1;
      else if (item.event_type === "trabalho") trabalhos += 1;
      else seminarios += 1;

      createdEventIds.push(insertedEvent.id as string);

      if (item.sync_to_google !== false) {
        selectedEventsForGoogle.push({
          id: insertedEvent.id as string,
          title: insertedEvent.title as string,
          description: (insertedEvent.description as string | null) ?? null,
          event_type: insertedEvent.event_type as
            | "prova"
            | "trabalho"
            | "seminario",
          start_date: insertedEvent.start_date as string,
          end_date: insertedEvent.end_date as string,
          all_day: true,
          semesterCode:
            semesterCodeById.get(insertedEvent.semester_id as string) ??
            "2027.1",
          subject_id: subject.id,
          subjectName: subject.name,
          assessment_weight:
            (insertedEvent.assessment_weight as string | null) ?? null,
        });
      }
    }

    // 4. Atualiza status do plano de ensino na disciplina
    const { error: statusErr } = await supabase
      .from("subjects")
      .update({ syllabus_status: "importada" })
      .eq("id", subject.id);

    if (statusErr) {
      throw new Error(
        `Erro ao atualizar status da disciplina: ${statusErr.message}`
      );
    }

    // 5. Sincroniza com Google Agenda apenas os eventIds recém-criados selecionados
    let googleSync: SyllabusImportApiResponse["googleSync"] = null;
    if (payload.sync_selected_to_google && selectedEventsForGoogle.length > 0) {
      try {
        const syncResult = await syncEventsToGoogleCalendar(
          selectedEventsForGoogle,
          {
            onEventSynced: async ({
              id,
              googleEventId,
              calendarId,
              syncedAt,
            }) => {
              await supabase
                .from("calendar_events")
                .update({
                  google_event_id: googleEventId,
                  google_calendar_id: calendarId,
                  last_calendar_sync_at: syncedAt,
                })
                .eq("id", id);
            },
          }
        );

        googleSync = {
          created: syncResult.created,
          updated: syncResult.updated,
          skipped: syncResult.skipped,
          failed: syncResult.failed,
          total: syncResult.total,
          ...(syncResult.errors.length > 0
            ? { error: syncResult.errors[0] }
            : {}),
        };
      } catch (syncErr) {
        googleSync = {
          created: 0,
          updated: 0,
          skipped: 0,
          failed: selectedEventsForGoogle.length,
          total: selectedEventsForGoogle.length,
          error:
            syncErr instanceof Error
              ? syncErr.message
              : "Falha ao sincronizar datas selecionadas com o Google Agenda.",
        };
      }
    }

    const counts = {
      topics: insertedTopicsCount,
      classes: insertedClassesCount,
      provas,
      trabalhos,
      seminarios,
      totalDates: provas + trabalhos + seminarios,
    };

    const responseBody: SyllabusImportApiResponse = {
      ok: true,
      counts,
      createdEventIds,
      googleSync,
      summary: buildImportSummary(counts, googleSync),
    };

    return NextResponse.json(responseBody, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Não foi possível concluir a importação do plano de ensino.";

    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
