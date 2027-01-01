import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  compactNotionUuid,
  normalizeNotionUuid,
  syncNotionPageMarkdown,
  verifyNotionWebhookSignature,
} from "@/lib/notion";
import type { NotionNote } from "@/lib/types";

export const maxDuration = 30;

const webhookPayloadSchema = z
  .object({
    verification_token: z.string().min(1).optional(),
    type: z.string().optional(),
    entity: z
      .object({
        id: z.string(),
        type: z.string().optional(),
      })
      .optional(),
    data: z
      .object({
        page_id: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export async function POST(request: Request) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Não foi possível ler o corpo da requisição." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = rawBody.trim() ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json(
      { ok: false, error: "Payload JSON inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = webhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Formato de payload de webhook inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = parsed.data;

  // 1. Handshake inicial de verificação de assinatura do Notion
  if (payload.verification_token) {
    console.info(
      "[MedHub][Notion Webhook] verification_token recebido:",
      payload.verification_token
    );
    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 2. Validação HMAC-SHA256 para eventos reais
  const webhookSecret = process.env.NOTION_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    console.warn(
      "[MedHub][Notion Webhook] NOTION_WEBHOOK_SECRET não está configurada no servidor."
    );
    return NextResponse.json(
      { ok: false, error: "NOTION_WEBHOOK_SECRET não configurada." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const signature =
    request.headers.get("X-Notion-Signature") ??
    request.headers.get("x-notion-signature");

  if (!verifyNotionWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { ok: false, error: "Assinatura HMAC-SHA256 inválida." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 3. Processa apenas eventos de atualização de conteúdo de página
  if (payload.type !== "page.content_updated") {
    return NextResponse.json(
      {
        ok: true,
        ignored: true,
        eventType: payload.type ?? "unknown",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawPageId = payload.entity?.id ?? payload.data?.page_id;
  const normalizedPageId = normalizeNotionUuid(rawPageId);

  if (!normalizedPageId) {
    return NextResponse.json(
      { ok: true, ignored: true, reason: "page_id ausente ou inválido" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn(
      "[MedHub][Notion Webhook] Evento page.content_updated recebido, mas SUPABASE_SERVICE_ROLE_KEY não está configurada para sincronização em segundo plano."
    );
    return NextResponse.json(
      {
        ok: true,
        skipped: true,
        reason: "SUPABASE_SERVICE_ROLE_KEY não configurada",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const compactId = compactNotionUuid(normalizedPageId);
  const { data: noteRow, error: noteError } = await supabaseAdmin
    .from("notion_notes")
    .select("*")
    .or(
      `notion_page_id.eq.${normalizedPageId},notion_page_id.eq.${compactId}`
    )
    .limit(1)
    .maybeSingle();

  if (noteError) {
    console.error(
      "[MedHub][Notion Webhook] Erro ao buscar nota no Supabase:",
      noteError.message
    );
    return NextResponse.json(
      { ok: false, error: "Erro ao consultar nota no Supabase." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!noteRow) {
    return NextResponse.json(
      { ok: true, matched: false },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const note = noteRow as NotionNote;

  try {
    const synced = await syncNotionPageMarkdown(note.notion_page_id);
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

    const { error: updateNoteError } = await supabaseAdmin
      .from("notion_notes")
      .update(updatePayload)
      .eq("id", note.id);

    if (updateNoteError) {
      throw new Error(updateNoteError.message);
    }

    let updatedClassStatus = false;
    if (synced.hasSubstantiveContent && note.class_id) {
      const { error: statusError } = await supabaseAdmin
        .from("classes")
        .update({ status: "resumida" })
        .eq("id", note.class_id)
        .neq("status", "resumida");

      if (!statusError) {
        updatedClassStatus = true;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        matched: true,
        changed,
        updatedClassStatus,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error(
      "[MedHub][Notion Webhook] Falha ao sincronizar página:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Falha ao sincronizar conteúdo da página do Notion." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
