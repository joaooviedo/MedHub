import { NextResponse } from "next/server";
import { z } from "zod";
import { createClassSummaryPage } from "@/lib/notion";
import { NOTION_TEMPLATE_IDS } from "@/lib/notion-templates";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  ClassSession,
  CreateClassNotionResponse,
  NotionNote,
  Semester,
  SemesterCode,
  Subject,
  SubjectSemester,
  SyllabusTopic,
} from "@/lib/types";

export const maxDuration = 30;

const createNotionPageBodySchema = z.object({
  templateId: z.enum(NOTION_TEMPLATE_IDS).optional().default("livre"),
});

function resolveSemesterCodeForClass(
  classItem: ClassSession,
  subjectLinks: SubjectSemester[],
  semesters: Semester[]
): SemesterCode {
  const byId = new Map(semesters.map((s) => [s.id, s]));
  const linkedSemesters = subjectLinks
    .map((link) => byId.get(link.semester_id))
    .filter((s): s is Semester => Boolean(s));

  if (linkedSemesters.length === 1) {
    return linkedSemesters[0].code;
  }

  const classDate = classItem.scheduled_at.slice(0, 10);
  const candidates = linkedSemesters.length > 0 ? linkedSemesters : semesters;

  const matchingByDate = candidates.find(
    (s) => classDate >= s.start_date && classDate <= s.exam_end_date
  );
  if (matchingByDate) {
    return matchingByDate.code;
  }

  const active = candidates.find((s) => s.is_active) ?? semesters.find((s) => s.is_active);
  return active?.code ?? "2027.1";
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
  const { id: classId } = await context.params;

  if (!classId || classId.trim().length < 8) {
    return NextResponse.json<CreateClassNotionResponse>(
      { ok: false, error: "Identificador de aula inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let templateId: z.infer<typeof createNotionPageBodySchema>["templateId"] = "livre";
  try {
    const rawText = await request.text();
    const rawJson = rawText.trim() ? JSON.parse(rawText) : {};
    const parsed = createNotionPageBodySchema.safeParse(rawJson);
    if (!parsed.success) {
      return NextResponse.json<CreateClassNotionResponse>(
        {
          ok: false,
          error:
            parsed.error.issues[0]?.message ??
            "Template selecionado inválido.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    templateId = parsed.data.templateId;
  } catch {
    return NextResponse.json<CreateClassNotionResponse>(
      { ok: false, error: "JSON inválido no corpo da requisição." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 1. Localiza a aula
  const { data: classRow, error: classError } = await supabase
    .from("classes")
    .select("*")
    .eq("id", classId)
    .maybeSingle();

  if (classError) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: false,
        error: `Erro ao buscar aula no Supabase: ${classError.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!classRow) {
    return NextResponse.json<CreateClassNotionResponse>(
      { ok: false, error: "Aula não encontrada." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const classItem = classRow as ClassSession;

  // 2. Se já existe nota vinculada a esta aula, retorna imediatamente sem duplicar no Notion
  const { data: existingNote, error: existingError } = await supabase
    .from("notion_notes")
    .select("*")
    .eq("class_id", classItem.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: false,
        error: `Erro ao verificar resumo existente: ${existingError.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (existingNote) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: true,
        alreadyExists: true,
        note: existingNote as NotionNote,
        classStatus: classItem.status,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 3. Busca disciplina, semestres e temas vinculados à aula
  const [subjectRes, linksRes, semestersRes, classTopicsRes] = await Promise.all([
    supabase
      .from("subjects")
      .select("*")
      .eq("id", classItem.subject_id)
      .maybeSingle(),
    supabase
      .from("subject_semesters")
      .select("*")
      .eq("subject_id", classItem.subject_id),
    supabase.from("semesters").select("*").order("code"),
    supabase
      .from("class_topics")
      .select("syllabus_topic_id")
      .eq("class_id", classItem.id),
  ]);

  if (subjectRes.error || !subjectRes.data) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: false,
        error: subjectRes.error
          ? `Erro ao carregar disciplina da aula: ${subjectRes.error.message}`
          : "Disciplina da aula não encontrada.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const subject = subjectRes.data as Subject;
  const subjectLinks = (linksRes.data as SubjectSemester[]) ?? [];
  const semesters = (semestersRes.data as Semester[]) ?? [];
  const semesterCode = resolveSemesterCodeForClass(
    classItem,
    subjectLinks,
    semesters
  );

  let linkedTopics: Array<Pick<SyllabusTopic, "code" | "title">> = [];
  const topicIds = ((classTopicsRes.data as Array<{ syllabus_topic_id: string }>) ?? [])
    .map((row) => row.syllabus_topic_id)
    .filter(Boolean);

  if (topicIds.length > 0) {
    const { data: topicsData } = await supabase
      .from("syllabus_topics")
      .select("code, title, sort_order")
      .in("id", topicIds)
      .order("sort_order");

    if (topicsData) {
      linkedTopics = topicsData as Array<Pick<SyllabusTopic, "code" | "title">>;
    }
  }

  // 4. Cria a página no Notion com o template escolhido
  let createdPage;
  try {
    createdPage = await createClassSummaryPage({
      classItem,
      subject,
      semesterCode,
      topics: linkedTopics,
      templateId,
    });
  } catch (err) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível criar a página no Notion.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 5. Salva o vínculo e o snapshot inicial em `notion_notes`
  const nowIso = new Date().toISOString();
  const { data: insertedNote, error: insertError } = await supabase
    .from("notion_notes")
    .insert({
      subject_id: subject.id,
      class_id: classItem.id,
      notion_page_id: createdPage.notionPageId,
      notion_url: createdPage.notionUrl,
      markdown_content: createdPage.markdownContent,
      content_hash: createdPage.contentHash,
      last_synced_at: nowIso,
    })
    .select("*")
    .single();

  if (insertError) {
    return NextResponse.json<CreateClassNotionResponse>(
      {
        ok: false,
        error: `Página criada no Notion (${createdPage.notionUrl}), mas houve erro ao salvar em notion_notes: ${insertError.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json<CreateClassNotionResponse>(
    {
      ok: true,
      alreadyExists: false,
      note: insertedNote as NotionNote,
      classStatus: classItem.status,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
