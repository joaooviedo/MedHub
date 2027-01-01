import { NextResponse } from "next/server";
import { checkGoogleCalendarStatus } from "@/lib/google-calendar";
import { requireAuthenticatedUser } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const status = await checkGoogleCalendarStatus();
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
        : "Erro inesperado ao verificar a conexão com o Google Agenda.";
    return NextResponse.json(
      {
        connected: false,
        configured: false,
        step: "auth" as const,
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
