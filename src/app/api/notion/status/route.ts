import { NextResponse } from "next/server";
import { testNotionConnection } from "@/lib/notion";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireAuthenticatedUser({ timeoutMs: 8_000 });
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const status = await testNotionConnection();
    return NextResponse.json(status, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro inesperado ao verificar a conexão com o Notion.";
    return NextResponse.json(
      {
        connected: false,
        configured: false,
        databaseTitle: null,
        error: message,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
