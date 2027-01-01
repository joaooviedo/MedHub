export type SemesterCode = "2027.1" | "2027.2";

export type CalendarEventType =
  | "marco"
  | "feriado"
  | "nao_letivo"
  | "recesso"
  | "matricula"
  | "exame"
  | "prova"
  | "trabalho"
  | "seminario"
  | "evento";

export type CalendarEventSource =
  | "institucional"
  | "plano_de_ensino"
  | "manual";

export type AssessmentEventType = "prova" | "trabalho" | "seminario";

export type SubjectShift = "manha" | "tarde";

export type SubjectPeriodicity = "semestral" | "anual";

export type EnrollmentStatus = "confirmada" | "prevista" | "a_definir";

export type SyllabusStatus = "pendente" | "importada";

export type MasteryStatus =
  | "nao_iniciado"
  | "em_estudo"
  | "revisao"
  | "dominado";

export type ClassType = "teorica" | "pratica" | "ambulatorio" | "seminario";

export type ClassStatus = "planejada" | "assistida" | "resumida";

export type ReviewItemType = "conceito" | "flashcard" | "erro";

export type KnowledgeGraphNodeType =
  | "conceito"
  | "doenca"
  | "sintoma"
  | "farmaco"
  | "exame"
  | "procedimento"
  | "guideline";

export type KnowledgeGraphRelationType =
  | "pre_requisito"
  | "causa"
  | "trata"
  | "diagnostica"
  | "correlaciona"
  | "contraindica"
  | "parte_de";

export interface WeeklyScheduleSlot {
  /** 1 = Segunda, 2 = Terça, 3 = Quarta, 4 = Quinta, 5 = Sexta, 6 = Sábado */
  day: 1 | 2 | 3 | 4 | 5 | 6;
  /** Formato HH:mm (ex.: "14:10") */
  start: string;
  /** Formato HH:mm (ex.: "15:50") */
  end: string;
}

export interface Semester {
  id: string;
  code: SemesterCode;
  name: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  exam_start_date: string; // YYYY-MM-DD
  exam_end_date: string; // YYYY-MM-DD
  school_days_count: number;
  is_active: boolean;
}

export interface Subject {
  id: string;
  code: string;
  department: string;
  name: string;
  color: string;
  shift: SubjectShift;
  periodicity: SubjectPeriodicity;
  syllabus_status: SyllabusStatus;
  notes: string | null;
}

export interface SubjectSemester {
  id: string;
  subject_id: string;
  semester_id: string;
  class_group: string;
  enrollment_status: EnrollmentStatus;
  weekly_schedule_json: WeeklyScheduleSlot[];
}

export interface SubjectOffering {
  subject: Subject;
  link: SubjectSemester;
  semesterCode: SemesterCode;
}

export interface CalendarEvent {
  id: string;
  semester_id: string;
  title: string;
  description: string | null;
  event_type: CalendarEventType;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  all_day: boolean;
  subject_id: string | null;
  source: CalendarEventSource;
  assessment_weight: string | null;
  google_event_id: string | null;
  google_calendar_id: string | null;
  last_calendar_sync_at: string | null;
}

export interface SyllabusTopic {
  id: string;
  subject_id: string;
  parent_id: string | null;
  code: string | null;
  title: string;
  sort_order: number;
  mastery_status: MasteryStatus;
}

export interface ClassSession {
  id: string;
  subject_id: string;
  title: string;
  scheduled_at: string; // ISO timestamptz
  duration_minutes: number;
  class_type: ClassType;
  status: ClassStatus;
  google_event_id: string | null;
  last_calendar_sync_at: string | null;
}

export interface ClassTopic {
  class_id: string;
  syllabus_topic_id: string;
}

export interface NotionNote {
  id: string;
  subject_id: string;
  class_id: string | null;
  notion_page_id: string;
  notion_url: string;
  markdown_content: string;
  content_hash: string | null;
  last_synced_at: string | null;
}

export interface ReviewItem {
  id: string;
  subject_id: string;
  syllabus_topic_id: string | null;
  notion_note_id: string | null;
  item_type: ReviewItemType;
  prompt: string | null;
  answer: string | null;
  fsrs_state_json: Record<string, unknown>;
  due_date: string;
  exam_deadline: string | null;
}

export interface KnowledgeGraphNode {
  id: string;
  subject_id: string | null;
  syllabus_topic_id: string | null;
  node_type: KnowledgeGraphNodeType;
  label: string;
  summary: string | null;
  metadata_json: Record<string, unknown>;
}

export interface KnowledgeGraphEdge {
  id: string;
  source_node_id: string;
  target_node_id: string;
  relation_type: KnowledgeGraphRelationType;
  weight: number;
  metadata_json: Record<string, unknown>;
}

export interface MedHubDataSnapshot {
  semesters: Semester[];
  subjects: Subject[];
  subjectSemesters: SubjectSemester[];
  calendarEvents: CalendarEvent[];
  syllabusTopics: SyllabusTopic[];
  classes: ClassSession[];
  notionNotes: NotionNote[];
  reviewItems: ReviewItem[];
}

export type NotionTemplateId =
  | "livre"
  | "clinico"
  | "diagnostico_farmaco"
  | "conceitual_procedimental";

export interface NotionStatusResponse {
  connected: boolean;
  configured?: boolean;
  databaseTitle: string | null;
  error?: string;
}

export interface CreateClassNotionResponse {
  ok: boolean;
  alreadyExists?: boolean;
  note?: NotionNote;
  classStatus?: ClassStatus;
  error?: string;
}

export interface SyncClassNotionResponse {
  ok: boolean;
  changed?: boolean;
  updatedClassStatus?: boolean;
  classStatus?: ClassStatus;
  note?: NotionNote;
  error?: string;
}

export type GoogleCalendarStatusStep =
  | "env"
  | "key_format"
  | "auth"
  | "calendar_api";

export interface GoogleCalendarStatusResponse {
  connected: boolean;
  configured?: boolean;
  calendarName?: string | null;
  timeZone?: string | null;
  step?: GoogleCalendarStatusStep;
  error?: string;
}

export interface GoogleCalendarSyncResponse {
  ok: boolean;
  semesterCode: SemesterCode;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  total: number;
  syncedAt: string;
  syncedEvents: Array<{
    id: string;
    googleEventId: string;
  }>;
  errors?: string[];
  error?: string;
}
