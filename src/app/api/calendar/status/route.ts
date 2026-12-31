import { NextResponse } from "next/server";
import { checkGoogleCalendarStatus } from "@/lib/google-calendar";

export async function GET() {
  const status = await checkGoogleCalendarStatus();
  return NextResponse.json(status, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
