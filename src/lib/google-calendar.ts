import { JWT } from "google-auth-library";
import type {
  CalendarEventType,
  GoogleCalendarStatusResponse,
  SemesterCode,
} from "./types";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";
const GOOGLE_REQUEST_TIMEOUT_MS = 8_000;
const WRITE_PAUSE_MS = 300;
const RETRY_BACKOFF_MS = [1_000, 2_000, 4_000, 8_000] as const;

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
  subject_id?: string | null;
  subjectName?: string | null;
  assessment_weight?: string | null;
  google_event_id?: string | null;
}

interface GoogleEventListItem {
  id?: string;
  summary?: string;
  description?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

interface GoogleCalendarListResponse {
  items?: GoogleEventListItem[];
  nextPageToken?: string;
}

interface GoogleErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{
      reason?: string;
      message?: string;
    }>;
  };
}

export interface SyncEventProgressRecord {
  id: string;
  googleEventId: string;
  calendarId: string;
  syncedAt: string;
  action: "created" | "updated" | "skipped";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizePrivateKey(rawKey: string): string {
  let cleaned = rawKey.trim();
  while (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  return cleaned
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n");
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
 * Soma (ou subtrai) dias de uma data ISO YYYY-MM-DD em UTC.
 */
function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(
    Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + deltaDays)
  );
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Converte end_date inclusivo (YYYY-MM-DD) para end.date exclusivo (+1 dia),
 * conforme padrão RFC da Google Calendar API v3 para eventos de dia inteiro.
 */
export function addOneDayIso(isoDate: string): string {
  return shiftIsoDateDays(isoDate, 1);
}

function isGoogleRateLimitResponse(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;

  try {
    const parsed = JSON.parse(bodyText) as GoogleErrorPayload;
    const reasons = (parsed.error?.errors ?? []).map((e) => e.reason ?? "");
    if (
      reasons.includes("rateLimitExceeded") ||
      reasons.includes("userRateLimitExceeded")
    ) {
      return true;
    }
  } catch {
    // Fallback para busca textual abaixo
  }

  return (
    bodyText.includes("rateLimitExceeded") ||
    bodyText.includes("userRateLimitExceeded")
  );
}

/**
 * Executa requisição à Google Calendar API com timeout de 8s e retry automático
 * com backoff exponencial (1s, 2s, 4s, 8s) para HTTP 429 ou 403 rateLimitExceeded.
 */
async function fetchGoogleWithBackoff(
  url: string,
  init: Omit<RequestInit, "signal">
): Promise<{ response: Response; bodyText: string }> {
  let attempt = 0;

  while (true) {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(GOOGLE_REQUEST_TIMEOUT_MS),
    });

    const bodyText = await response.text();

    if (response.ok) {
      return { response, bodyText };
    }

    if (
      isGoogleRateLimitResponse(response.status, bodyText) &&
      attempt < RETRY_BACKOFF_MS.length
    ) {
      const waitMs = RETRY_BACKOFF_MS[attempt];
      attempt += 1;
      await sleep(waitMs);
      continue;
    }

    return { response, bodyText };
  }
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

async function listExistingEventsInWindow(
  calendarId: string,
  token: string,
  timeMin: string,
  timeMax: string
): Promise<{
  byMedhubId: Map<string, GoogleEventListItem>;
  byGoogleId: Map<string, GoogleEventListItem>;
}> {
  const byMedhubId = new Map<string, GoogleEventListItem>();
  const byGoogleId = new Map<string, GoogleEventListItem>();

  const params = new URLSearchParams({
    maxResults: "250",
    showDeleted: "false",
    singleEvents: "false",
    timeMin,
    timeMax,
  });

  const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
  const { response, bodyText } = await fetchGoogleWithBackoff(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Falha ao consultar eventos existentes no Google Agenda (HTTP ${response.status}).`
    );
  }

  const payload = JSON.parse(bodyText) as GoogleCalendarListResponse;
  for (const item of payload.items ?? []) {
    if (item.id) {
      byGoogleId.set(item.id, item);
    }
    const medhubEventId = item.extendedProperties?.private?.medhubEventId;
    if (medhubEventId && item.id) {
      byMedhubId.set(medhubEventId, item);
    }
  }

  return { byMedhubId, byGoogleId };
}

const EVENT_TYPE_COLOR_ID: Record<CalendarEventType, string> = {
  marco: "7", // Peacock
  matricula: "9", // Blueberry
  feriado: "11", // Tomato
  nao_letivo: "6", // Tangerine
  recesso: "5", // Banana
  exame: "4", // Flamingo
  prova: "11", // Tomato (alta visibilidade)
  trabalho: "3", // Grape
  seminario: "5", // Banana
  evento: "2", // Sage
};

const ASSESSMENT_REMINDER_TYPES = new Set<CalendarEventType>([
  "prova",
  "trabalho",
  "seminario",
]);

function formatGoogleEventSummary(event: SyncableCalendarEvent): string {
  const title = event.title.trim();
  const subjectName = event.subjectName?.trim();

  if (!event.subject_id || !subjectName) {
    return title;
  }

  const normalizedTitle = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const normalizedSubject = subjectName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (normalizedTitle.includes(normalizedSubject)) {
    return title;
  }

  return `[${subjectName}] ${title}`;
}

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
    trabalho: "Trabalho",
    seminario: "Seminário",
    evento: "Evento UFCSPA",
  };

  const descriptionLines = [
    event.description?.trim(),
    event.subjectName?.trim()
      ? `Disciplina: ${event.subjectName.trim()}`
      : null,
    event.assessment_weight?.trim()
      ? `Peso / Valor: ${event.assessment_weight.trim()}`
      : null,
    `Tipo: ${typeLabelMap[event.event_type]}`,
    `Semestre: ${event.semesterCode.replace(".", "/")} — MedHub UFCSPA`,
  ].filter(Boolean);

  const includeAssessmentReminders = ASSESSMENT_REMINDER_TYPES.has(
    event.event_type
  );

  return {
    summary: formatGoogleEventSummary(event),
    description: descriptionLines.join("\n\n"),
    start: { date: event.start_date },
    end: { date: exclusiveEndDate },
    transparency: "transparent",
    colorId: EVENT_TYPE_COLOR_ID[event.event_type],
    ...(includeAssessmentReminders
      ? {
          reminders: {
            useDefault: false,
            overrides: [
              { method: "popup", minutes: 10080 }, // 7 dias antes
              { method: "popup", minutes: 1440 }, // 1 dia antes
            ],
          },
        }
      : {}),
    extendedProperties: {
      private: {
        medhubEventId: event.id,
        medhubSource: "medhub-ufcspa-2027",
        medhubSemesterCode: event.semesterCode,
        medhubEventType: event.event_type,
        ...(event.subject_id ? { medhubSubjectId: event.subject_id } : {}),
      },
    },
  };
}

function isSameGoogleEventContent(
  existing: GoogleEventListItem,
  desired: ReturnType<typeof buildGoogleEventPayload>
): boolean {
  const existingSummary = (existing.summary ?? "").trim();
  const desiredSummary = desired.summary.trim();
  const existingDescription = (existing.description ?? "").trim();
  const desiredDescription = desired.description.trim();
  const existingStart = existing.start?.date ?? "";
  const existingEnd = existing.end?.date ?? "";

  return (
    existingSummary === desiredSummary &&
    existingDescription === desiredDescription &&
    existingStart === desired.start.date &&
    existingEnd === desired.end.date
  );
}

function computeSemesterTimeWindow(events: SyncableCalendarEvent[]): {
  timeMin: string;
  timeMax: string;
} {
  if (events.length === 0) {
    return {
      timeMin: "2027-01-01T00:00:00Z",
      timeMax: "2028-01-15T00:00:00Z",
    };
  }

  let minStart = events[0].start_date;
  let maxEnd = events[0].end_date;

  for (const event of events) {
    if (event.start_date < minStart) minStart = event.start_date;
    if (event.end_date > maxEnd) maxEnd = event.end_date;
  }

  const paddedMin = shiftIsoDateDays(minStart, -2);
  const paddedMax = shiftIsoDateDays(maxEnd, 3);

  return {
    timeMin: `${paddedMin}T00:00:00Z`,
    timeMax: `${paddedMax}T23:59:59Z`,
  };
}

export async function syncEventsToGoogleCalendar(
  events: SyncableCalendarEvent[],
  options?: {
    onEventSynced?: (record: SyncEventProgressRecord) => Promise<void> | void;
  }
): Promise<{
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  total: number;
  calendarId: string;
  syncedAt: string;
  syncedEvents: Array<{ id: string; googleEventId: string }>;
  errors: string[];
}> {
  const validation = validateGoogleCalendarConfig();
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const { config } = validation;
  const token = await getAccessToken(config);
  const { timeMin, timeMax } = computeSemesterTimeWindow(events);

  // Uma única chamada GET listando eventos existentes no intervalo do semestre
  const { byMedhubId, byGoogleId } = await listExistingEventsInWindow(
    config.calendarId,
    token,
    timeMin,
    timeMax
  );

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let hasPerformedWrite = false;
  const syncedEvents: Array<{ id: string; googleEventId: string }> = [];
  const errors: string[] = [];

  // Processamento SEQUENCIAL (nunca Promise.all) com pausa de 300ms entre escritas
  for (const event of events) {
    const desiredPayload = buildGoogleEventPayload(event);
    const existing =
      byMedhubId.get(event.id) ??
      (event.google_event_id ? byGoogleId.get(event.google_event_id) : undefined);

    try {
      // Se já existe no Google Agenda com mesmo título, descrição e datas, pula a escrita
      if (existing?.id && isSameGoogleEventContent(existing, desiredPayload)) {
        const syncedAt = new Date().toISOString();
        skipped += 1;
        syncedEvents.push({ id: event.id, googleEventId: existing.id });
        if (options?.onEventSynced) {
          await options.onEventSynced({
            id: event.id,
            googleEventId: existing.id,
            calendarId: config.calendarId,
            syncedAt,
            action: "skipped",
          });
        }
        continue;
      }

      if (hasPerformedWrite) {
        await sleep(WRITE_PAUSE_MS);
      }
      hasPerformedWrite = true;

      if (existing?.id) {
        const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}/events/${encodeURIComponent(existing.id)}`;
        const { response, bodyText } = await fetchGoogleWithBackoff(url, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(desiredPayload),
        });

        if (!response.ok) {
          throw new Error(
            `Erro ao atualizar "${event.title}" (HTTP ${response.status}): ${bodyText.slice(0, 160)}`
          );
        }

        const saved = JSON.parse(bodyText) as { id: string };
        const syncedAt = new Date().toISOString();
        updated += 1;
        syncedEvents.push({ id: event.id, googleEventId: saved.id });
        if (options?.onEventSynced) {
          await options.onEventSynced({
            id: event.id,
            googleEventId: saved.id,
            calendarId: config.calendarId,
            syncedAt,
            action: "updated",
          });
        }
        continue;
      }

      const url = `${CALENDAR_API_BASE}/calendars/${encodeURIComponent(config.calendarId)}/events`;
      const { response, bodyText } = await fetchGoogleWithBackoff(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(desiredPayload),
      });

      if (!response.ok) {
        throw new Error(
          `Erro ao criar "${event.title}" (HTTP ${response.status}): ${bodyText.slice(0, 160)}`
        );
      }

      const saved = JSON.parse(bodyText) as { id: string };
      const syncedAt = new Date().toISOString();
      created += 1;
      syncedEvents.push({ id: event.id, googleEventId: saved.id });
      if (options?.onEventSynced) {
        await options.onEventSynced({
          id: event.id,
          googleEventId: saved.id,
          calendarId: config.calendarId,
          syncedAt,
          action: "created",
        });
      }
    } catch (err) {
      failed += 1;
      const msg =
        err instanceof Error
          ? err.message
          : `Falha ao sincronizar "${event.title}".`;
      errors.push(msg);
    }
  }

  return {
    created,
    updated,
    skipped,
    failed,
    total: events.length,
    calendarId: config.calendarId,
    syncedAt: new Date().toISOString(),
    syncedEvents,
    errors,
  };
}
