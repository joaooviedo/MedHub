import { NextResponse } from "next/server";
import { checkGoogleCalendarStatus } from "@/lib/google-calendar";

export async function GET() {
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
