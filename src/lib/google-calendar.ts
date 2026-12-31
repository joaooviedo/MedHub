import { JWT } from "google-auth-library";
import type {
  CalendarEventType,
  GoogleCalendarStatusResponse,
  SemesterCode,
} from "./types";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";
const GOOGLE_REQUEST_TIMEOUT_MS = 8_000;

interface GoogleCalendarConfig {
  calendarId: string;
  serviceAccountEmail: string;
  privateKey: string;
}

type ConfigValidationResult =
  | { ok: true; config: GoogleCalendarConfig }
  | {
      ok: false;
      configured: boolean;
      step: "env" | "key_format";
      error: string;
    };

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
  let cleaned = rawKey.trim();
  while (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  return cleaned.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n/g, "\n");
}

function validateGoogleCalendarConfig(): ConfigValidationResult {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim() ?? "";
  const serviceAccountEmail =
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const rawPrivateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? "";

  const missing: string[] = [];
  if (!calendarId) missing.push("GOOGLE_CALENDAR_ID");
  if (!serviceAccountEmail) missing.push("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  if (!rawPrivateKey.trim()) missing.push("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY");

  if (missing.length > 0) {
    return {
      ok: false,
      configured: false,
      step: "env",
      error: `Variáveis de ambiente ausentes no servidor: ${missing.join(", ")}.`,
    };
  }

  const privateKey = normalizePrivateKey(rawPrivateKey);
  const hasPemMarkers =
    privateKey.includes("BEGIN PRIVATE KEY") &&
    privateKey.includes("END PRIVATE KEY");

  if (!hasPemMarkers) {
    return {
      ok: false,
      configured: true,
      step: "key_format",
      error:
        "Formato inválido em GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: a chave PEM deve conter BEGIN PRIVATE KEY e END PRIVATE KEY.",
    };
  }

  return {
    ok: true,
    config: {
      calendarId,
      serviceAccountEmail,
      privateKey,
    },
  };
}

function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    msg.includes("timeout") ||
    msg.includes("aborted") ||
    msg.includes("tempo limite")
  );
}

function raceWithAbortSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  timeoutMessage: string
): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(new Error(timeoutMessage));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new Error(timeoutMessage));
    };
    signal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
}

async function getAccessToken(config: GoogleCalendarConfig): Promise<string> {
  const authSignal = AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS);
  const jwtClient = new JWT({
    email: config.serviceAccountEmail,
    key: config.privateKey,
    scopes: [CALENDAR_SCOPE],
  });

  jwtClient.transporter.defaults = {
    ...jwtClient.transporter.defaults,
    timeout: GOOGLE_REQUEST_TIMEOUT_MS,
    signal: authSignal,
  };

  const credentials = await raceWithAbortSignal(
    jwtClient.authorize(),
    authSignal,
    "Tempo limite de 8s excedido ao obter token OAuth do Google (possível falha de rede ou host bloqueado)."
  );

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
  const validation = validateGoogleCalendarConfig();
  if (!validation.ok) {
    return {
      connected: false,
      configured: validation.configured,
      step: validation.step,
      error: validation.error,
    };
  }

  const { config } = validation;
  let token: string;

  try {
    token = await getAccessToken(config);
  } catch (err) {
    const errorMessage = isTimeoutError(err)
      ? "Tempo limite (8s) ao autenticar a Service Account no Google. Verifique a conectividade de rede ou bloqueio de host."
      : err instanceof Error
        ? `Falha na autenticação da Service Account: ${err.message}`
        : "Falha ao autenticar com a Service Account do Google.";

    return {
      connected: false,
      configured: true,
      step: "auth",
      error: errorMessage,
    };
  }

  try {
    const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      let friendlyError: string;
      if (response.status === 403) {
        friendlyError =
          "Permissão negada (HTTP 403). Compartilhe a agenda com o e-mail da Service Account com permissão de alteração de eventos.";
      } else if (response.status === 404) {
        friendlyError =
          "Agenda não encontrada (HTTP 404). Confirme se GOOGLE_CALENDAR_ID está correto e compartilhado com a Service Account.";
      } else {
        friendlyError = `Google Calendar API retornou HTTP ${response.status} (${response.statusText || "erro"}).`;
      }

      return {
        connected: false,
        configured: true,
        step: "calendar_api",
        error: friendlyError,
      };
    }

    const data = (await response.json()) as {
      summary?: string;
      timeZone?: string;
    };

    return {
      connected: true,
      configured: true,
      calendarName: data.summary ?? "Google Agenda conectada",
      timeZone: data.timeZone ?? null,
    };
  } catch (err) {
    const errorMessage = isTimeoutError(err)
      ? "Tempo limite (8s) ao consultar a Google Calendar API. Verifique a conexão de rede do servidor."
      : err instanceof Error
        ? `Erro de rede ao consultar a Google Calendar API: ${err.message}`
        : "Erro de rede ao consultar a Google Calendar API.";

    return {
      connected: false,
      configured: true,
      step: "calendar_api",
      error: errorMessage,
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
      signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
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
  const validation = validateGoogleCalendarConfig();
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const { config } = validation;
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
            signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
          });

          if (!res.ok) {
            const detail = await res.text().catch(() => "");
            throw new Error(
              `Erro ao atualizar "${event.title}" no Google Agenda (HTTP ${res.status}): ${detail.slice(0, 160)}`
            );
          }

          const saved = (await res.json()) as { id: string };
          return {
            action: "updated" as const,
            id: event.id,
            googleEventId: saved.id,
          };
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
          signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          throw new Error(
            `Erro ao criar "${event.title}" no Google Agenda (HTTP ${res.status}): ${detail.slice(0, 160)}`
          );
        }

        const saved = (await res.json()) as { id: string };
        return {
          action: "created" as const,
          id: event.id,
          googleEventId: saved.id,
        };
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
