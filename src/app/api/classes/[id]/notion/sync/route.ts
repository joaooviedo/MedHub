import { NextResponse } from "next/server";
import { syncNotionPageMarkdown } from "@/lib/notion";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import type {
  ClassSession,
  ClassStatus,
  NotionNote,
  SyncClassNotionResponse,
} from "@/lib/types";

export const maxDuration = 30;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuthenticatedUser({ timeoutMs: 8_000 });
  if (!auth.ok) {
    return auth.response;
  }

  const { supabase } = auth;
  const { id: classId } = await context.params;

  if (!classId || classId.trim().length < 8) {
    return NextResponse.json<SyncClassNotionResponse>(
      { ok: false, error: "Identificador de aula inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const [classRes, noteRes] = await Promise.all([
    supabase.from("classes").select("*").eq("id", classId).maybeSingle(),
    supabase
      .from("notion_notes")
      .select("*")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (classRes.error) {
    return NextResponse.json<SyncClassNotionResponse>(
      {
        ok: false,
        error: `Erro ao localizar aula: ${classRes.error.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!classRes.data) {
    return NextResponse.json<SyncClassNotionResponse>(
      { ok: false, error: "Aula não encontrada." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (noteRes.error) {
    return NextResponse.json<SyncClassNotionResponse>(
      {
        ok: false,
        error: `Erro ao buscar resumo vinculado: ${noteRes.error.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!noteRes.data) {
    return NextResponse.json<SyncClassNotionResponse>(
      {
        ok: false,
        error: "Esta aula ainda não possui um resumo vinculado no Notion.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const classItem = classRes.data as ClassSession;
  const note = noteRes.data as NotionNote;

  let synced;
  try {
    synced = await syncNotionPageMarkdown(note.notion_page_id);
  } catch (err) {
    return NextResponse.json<SyncClassNotionResponse>(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível sincronizar a página do Notion.",
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  const nowIso = new Date().toISOString();
  const changed = !note.content_hash || note.content_hash !== synced.contentHash;

  const updatePayload = changed
    ? {
        markdown_content: synced.markdown,
        content_hash: synced.contentHash,
        last_synced_at: nowIso,
      }
    : {
        last_synced_at: nowIso,
      };

  const { data: updatedNote, error: updateNoteError } = await supabase
    .from("notion_notes")
    .update(updatePayload)
    .eq("id", note.id)
    .select("*")
    .single();

  if (updateNoteError) {
    return NextResponse.json<SyncClassNotionResponse>(
      {
        ok: false,
        error: `Erro ao salvar resumo sincronizado: ${updateNoteError.message}`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  let finalClassStatus: ClassStatus = classItem.status;
  let updatedClassStatus = false;

  if (synced.hasSubstantiveContent && classItem.status !== "resumida") {
    const { error: statusError } = await supabase
      .from("classes")
      .update({ status: "resumida" })
      .eq("id", classItem.id);

    if (!statusError) {
      finalClassStatus = "resumida";
      updatedClassStatus = true;
    }
  }

  return NextResponse.json<SyncClassNotionResponse>(
    {
      ok: true,
      changed,
      updatedClassStatus,
      classStatus: finalClassStatus,
      note: updatedNote as NotionNote,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
