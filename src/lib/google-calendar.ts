import { JWT } from "google-auth-library";
import type {
  CalendarEventType,
  GoogleCalendarStatusResponse,
  SemesterCode,
} from "./types";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";

interface GoogleCalendarConfig {
  calendarId: string;
  serviceAccountEmail: string;
  privateKey: string;
}

export interface SyncableCalendarEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: CalendarEventType;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  all_day: boolean;
  semesterCode: SemesterCode;
}

interface GoogleEventListItem {
  id?: string;
  summary?: string;
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

interface GoogleCalendarListResponse {
  items?: GoogleEventListItem[];
  nextPageToken?: string;
}

function normalizePrivateKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  const unwrapped =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ? trimmed.slice(1, -1)
      : trimmed;

  return unwrapped.replace(/\\n/g, "\n");
}

function getGoogleCalendarConfig(): GoogleCalendarConfig | null {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const rawPrivateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;

  if (!calendarId || !serviceAccountEmail || !rawPrivateKey?.trim()) {
    return null;
  }

  return {
    calendarId,
    serviceAccountEmail,
    privateKey: normalizePrivateKey(rawPrivateKey),
  };
}

async function getAccessToken(config: GoogleCalendarConfig): Promise<string> {
  const jwtClient = new JWT({
    email: config.serviceAccountEmail,
    key: config.privateKey,
    scopes: [CALENDAR_SCOPE],
  });

  const credentials = await jwtClient.authorize();
  if (!credentials.access_token) {
    throw new Error(
      "Não foi possível obter o token de acesso da Service Account do Google."
    );
  }

  return credentials.access_token;
}

/**
 * Converte end_date inclusivo (YYYY-MM-DD) para end.date exclusivo (+1 dia),
 * conforme padrão RFC da Google Calendar API v3 para eventos de dia inteiro.
 */
export function addOneDayIso(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function checkGoogleCalendarStatus(): Promise<GoogleCalendarStatusResponse> {
  const config = getGoogleCalendarConfig();

  if (!config) {
    return {
      configured: false,
      connected: false,
      calendarName: null,
      timeZone: null,
      error:
        "Credenciais da Service Account do Google Agenda não configuradas no servidor.",
    };
  }

  try {
    const token = await getAccessToken(config);
    const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const statusText = response.statusText || "Erro na API";
      return {
        configured: true,
        connected: false,
        calendarName: null,
        timeZone: null,
        error: `Google Calendar respondeu HTTP ${response.status} (${statusText}). Verifique o compartilhamento da agenda com a Service Account.`,
      };
    }

    const data = (await response.json()) as {
      summary?: string;
      timeZone?: string;
    };

    return {
      configured: true,
      connected: true,
      calendarName: data.summary ?? "Google Agenda conectada",
      timeZone: data.timeZone ?? null,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Falha ao autenticar com a Service Account do Google.";
    return {
      configured: true,
      connected: false,
      calendarName: null,
      timeZone: null,
      error: message,
    };
  }
}

async function listExistingMedHubEvents(
  calendarId: string,
  token: string
): Promise<Map<string, string>> {
  const existingByMedhubId = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      maxResults: "250",
      showDeleted: "false",
      singleEvents: "false",
      timeMin: "2027-01-01T00:00:00Z",
      timeMax: "2028-01-15T00:00:00Z",
    });
    if (pageToken) {
      params.set("pageToken", pageToken);
    }

    const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Falha ao consultar eventos existentes no Google Agenda (HTTP ${response.status}).`
      );
    }

    const payload = (await response.json()) as GoogleCalendarListResponse;
    for (const item of payload.items ?? []) {
      const medhubEventId = item.extendedProperties?.private?.medhubEventId;
      if (medhubEventId && item.id) {
        existingByMedhubId.set(medhubEventId, item.id);
      }
    }

    pageToken = payload.nextPageToken;
  } while (pageToken);

  return existingByMedhubId;
}

const EVENT_TYPE_COLOR_ID: Record<CalendarEventType, string> = {
  marco: "7", // Peacock
  matricula: "9", // Blueberry
  feriado: "11", // Tomato
  nao_letivo: "6", // Tangerine
  recesso: "5", // Banana
  exame: "4", // Flamingo
  prova: "3", // Grape
  evento: "2", // Sage
};

function buildGoogleEventPayload(event: SyncableCalendarEvent) {
  const exclusiveEndDate = addOneDayIso(event.end_date);
  const typeLabelMap: Record<CalendarEventType, string> = {
    marco: "Marco Letivo",
    matricula: "Matrícula",
    feriado: "Feriado",
    nao_letivo: "Dia Não Letivo",
    recesso: "Recesso",
    exame: "Exame Final",
    prova: "Prova",
    evento: "Evento UFCSPA",
  };

  const descriptionLines = [
    event.description?.trim(),
    `Tipo: ${typeLabelMap[event.event_type]}`,
    `Semestre: ${event.semesterCode.replace(".", "/")} — MedHub UFCSPA`,
  ].filter(Boolean);

  return {
    summary: event.title,
    description: descriptionLines.join("\n\n"),
    start: { date: event.start_date },
    end: { date: exclusiveEndDate },
    transparency: "transparent",
    colorId: EVENT_TYPE_COLOR_ID[event.event_type],
    extendedProperties: {
      private: {
        medhubEventId: event.id,
        medhubSource: "medhub-ufcspa-2027",
        medhubSemesterCode: event.semesterCode,
        medhubEventType: event.event_type,
      },
    },
  };
}

export async function syncEventsToGoogleCalendar(
  events: SyncableCalendarEvent[]
): Promise<{
  created: number;
  updated: number;
  total: number;
  calendarId: string;
  syncedAt: string;
  syncedEvents: Array<{ id: string; googleEventId: string }>;
}> {
  const config = getGoogleCalendarConfig();
  if (!config) {
    throw new Error(
      "Credenciais do Google Agenda não configuradas no ambiente do servidor."
    );
  }

  const token = await getAccessToken(config);
  const existingMap = await listExistingMedHubEvents(config.calendarId, token);

  let created = 0;
  let updated = 0;
  const syncedEvents: Array<{ id: string; googleEventId: string }> = [];

  const batchSize = 4;
  for (let i = 0; i < events.length; i += batchSize) {
    const batch = events.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (event) => {
        const body = buildGoogleEventPayload(event);
        const existingGoogleId = existingMap.get(event.id);

        if (existingGoogleId) {
          const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}/events/${encodeURIComponent(existingGoogleId)}`;
          const res = await fetch(url, {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(body),
            cache: "no-store",
          });

          if (!res.ok) {
            const detail = await res.text().catch(() => "");
            throw new Error(
              `Erro ao atualizar "${event.title}" no Google Agenda (HTTP ${res.status}): ${detail.slice(0, 160)}`
            );
          }

          const saved = (await res.json()) as { id: string };
          return { action: "updated" as const, id: event.id, googleEventId: saved.id };
        }

        const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}/events`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(body),
          cache: "no-store",
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          throw new Error(
            `Erro ao criar "${event.title}" no Google Agenda (HTTP ${res.status}): ${detail.slice(0, 160)}`
          );
        }

        const saved = (await res.json()) as { id: string };
        return { action: "created" as const, id: event.id, googleEventId: saved.id };
      })
    );

    for (const r of results) {
      if (r.action === "created") created += 1;
      else updated += 1;
      syncedEvents.push({ id: r.id, googleEventId: r.googleEventId });
    }
  }

  return {
    created,
    updated,
    total: events.length,
    calendarId: config.calendarId,
    syncedAt: new Date().toISOString(),
    syncedEvents,
  };
}
