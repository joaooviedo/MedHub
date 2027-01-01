"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { INITIAL_MEDHUB_DATA, SEMESTER_IDS } from "./mock-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "./supabase/client";
import type {
  ClassSession,
  ClassStatus,
  ClassType,
  EnrollmentStatus,
  MasteryStatus,
  MedHubDataSnapshot,
  NotionNote,
  Semester,
  SemesterCode,
  Subject,
  SubjectOffering,
  SubjectSemester,
  WeeklyScheduleSlot,
} from "./types";

const LOCAL_STORAGE_KEY = "medhub_phase1_state_v1";

interface PersistedState {
  activeSemesterCode: SemesterCode;
  data: MedHubDataSnapshot;
}

export interface AddClassInput {
  subjectId: string;
  title: string;
  scheduledAt: string; // ISO string
  durationMinutes: number;
  classType: ClassType;
  status: ClassStatus;
}

interface MedHubContextValue {
  storageMode: "supabase" | "local";
  hydrated: boolean;
  userEmail: string | null;
  authError: string | null;
  data: MedHubDataSnapshot;
  activeSemesterCode: SemesterCode;
  activeSemester: Semester;
  setActiveSemesterCode: (code: SemesterCode) => void;
  getOfferingsForSemester: (code: SemesterCode) => SubjectOffering[];
  getSubjectById: (id: string) => Subject | undefined;
  getSubjectLinks: (subjectId: string) => Array<{
    link: SubjectSemester;
    semester: Semester;
  }>;
  moveSubjectToSemester: (
    subjectId: string,
    targetSemesterCode: SemesterCode
  ) => Promise<void>;
  updateEnrollmentStatus: (
    subjectSemesterId: string,
    status: EnrollmentStatus
  ) => Promise<void>;
  updateSubjectSemesterSchedule: (
    subjectSemesterId: string,
    slots: WeeklyScheduleSlot[]
  ) => Promise<void>;
  addClassSession: (input: AddClassInput) => Promise<ClassSession>;
  updateClassStatus: (classId: string, status: ClassStatus) => Promise<void>;
  deleteClassSession: (classId: string) => Promise<void>;
  updateTopicMastery: (
    topicId: string,
    status: MasteryStatus
  ) => Promise<void>;
  upsertNotionNote: (
    note: NotionNote,
    updatedClassStatus?: ClassStatus
  ) => void;
  refreshData: () => Promise<void>;
  markEventsSynced: (
    syncedEvents: Array<{ id: string; googleEventId: string }>,
    syncedAt: string
  ) => void;
  resetLocalState: () => void;
  signOut: () => Promise<void>;
}

const MedHubContext = createContext<MedHubContextValue | null>(null);

function generateLocalUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function isAuthOrRlsError(
  err: { code?: string; message?: string } | null | undefined,
  status?: number
): boolean {
  if (!err && status !== 401 && status !== 403) return false;
  if (status === 401 || status === 403) return true;
  const code = err?.code ?? "";
  const msg = (err?.message ?? "").toLowerCase();
  return (
    code === "42501" ||
    code === "PGRST301" ||
    msg.includes("permission denied") ||
    msg.includes("row-level security") ||
    msg.includes("jwt") ||
    msg.includes("not authenticated")
  );
}

function readLocalState(): PersistedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed?.data?.semesters?.length || !parsed?.data?.subjects?.length) {
      return null;
    }
    return {
      activeSemesterCode:
        parsed.activeSemesterCode === "2027.2" ? "2027.2" : "2027.1",
      data: {
        semesters: parsed.data.semesters,
        subjects: parsed.data.subjects,
        subjectSemesters:
          parsed.data.subjectSemesters ?? INITIAL_MEDHUB_DATA.subjectSemesters,
        calendarEvents:
          parsed.data.calendarEvents ?? INITIAL_MEDHUB_DATA.calendarEvents,
        syllabusTopics: parsed.data.syllabusTopics ?? [],
        classes: parsed.data.classes ?? [],
        notionNotes: parsed.data.notionNotes ?? [],
        reviewItems: parsed.data.reviewItems ?? [],
      },
    };
  } catch {
    return null;
  }
}

function writeLocalState(state: PersistedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora erros de cota em modo privado
  }
}

export function MedHubProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const supabaseEnabled = isSupabaseConfigured();

  const [storageMode, setStorageMode] = useState<"supabase" | "local">(
    supabaseEnabled ? "supabase" : "local"
  );
  const [hydrated, setHydrated] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeSemesterCode, setActiveSemesterCodeState] =
    useState<SemesterCode>("2027.1");
  const [data, setData] = useState<MedHubDataSnapshot>(INITIAL_MEDHUB_DATA);

  const fetchHydrationResult = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      const local = readLocalState();
      return {
        kind: "local" as const,
        data: local?.data ?? INITIAL_MEDHUB_DATA,
        activeSemesterCode: local?.activeSemesterCode ?? ("2027.1" as SemesterCode),
      };
    }

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      // Nunca cai silenciosamente no mock quando o erro for falta de autenticação
      if (userError || !user) {
        return {
          kind: "unauthenticated" as const,
        };
      }

      const [
        semestersRes,
        subjectsRes,
        subjectSemestersRes,
        eventsRes,
        topicsRes,
        classesRes,
        notionNotesRes,
        reviewsRes,
      ] = await Promise.all([
        supabase.from("semesters").select("*").order("code"),
        supabase.from("subjects").select("*").order("code"),
        supabase.from("subject_semesters").select("*"),
        supabase.from("calendar_events").select("*").order("start_date"),
        supabase.from("syllabus_topics").select("*").order("sort_order"),
        supabase
          .from("classes")
          .select("*")
          .order("scheduled_at", { ascending: false }),
        supabase
          .from("notion_notes")
          .select("*")
          .order("updated_at", { ascending: false }),
        supabase.from("review_items").select("*").order("due_date"),
      ]);

      const coreResponses = [
        semestersRes,
        subjectsRes,
        subjectSemestersRes,
        eventsRes,
      ];
      const authFailure = coreResponses.find((r) =>
        isAuthOrRlsError(r.error, r.status)
      );

      if (authFailure) {
        return {
          kind: "auth_error" as const,
          userEmail: user.email ?? null,
          error: `Sessão sem permissão/RLS no Supabase: ${authFailure.error?.message ?? "acesso negado."}`,
        };
      }

      if (
        !semestersRes.error &&
        semestersRes.data &&
        semestersRes.data.length > 0 &&
        !subjectsRes.error &&
        subjectsRes.data &&
        subjectsRes.data.length > 0 &&
        !subjectSemestersRes.error &&
        !eventsRes.error
      ) {
        const loadedSemesters = semestersRes.data as Semester[];
        const active =
          loadedSemesters.find((s) => s.is_active)?.code ?? "2027.1";
        return {
          kind: "supabase" as const,
          userEmail: user.email ?? null,
          activeSemesterCode: active,
          data: {
            semesters: loadedSemesters,
            subjects: subjectsRes.data as Subject[],
            subjectSemesters:
              (subjectSemestersRes.data as SubjectSemester[]) ?? [],
            calendarEvents:
              (eventsRes.data as MedHubDataSnapshot["calendarEvents"]) ?? [],
            syllabusTopics:
              (topicsRes.data as MedHubDataSnapshot["syllabusTopics"]) ?? [],
            classes: (classesRes.data as ClassSession[]) ?? [],
            notionNotes: (notionNotesRes.data as NotionNote[]) ?? [],
            reviewItems:
              (reviewsRes.data as MedHubDataSnapshot["reviewItems"]) ?? [],
          },
        };
      }

      const firstError = coreResponses.find((r) => r.error)?.error;
      return {
        kind: "auth_error" as const,
        userEmail: user.email ?? null,
        error: firstError
          ? `Não foi possível carregar os dados do Supabase: ${firstError.message}`
          : "Nenhum dado encontrado no Supabase. Verifique se o seed foi executado.",
      };
    } catch {
      // Fallback para localStorage apenas em indisponibilidade real de rede offline
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const local = readLocalState();
        return {
          kind: "local" as const,
          data: local?.data ?? INITIAL_MEDHUB_DATA,
          activeSemesterCode: local?.activeSemesterCode ?? ("2027.1" as SemesterCode),
        };
      }
      return {
        kind: "auth_error" as const,
        userEmail: null,
        error:
          "Falha de comunicação com o Supabase. Verifique sua conexão e recarregue a página.",
      };
    }
  }, []);

  const applyHydrationResult = useCallback(
    (result: Awaited<ReturnType<typeof fetchHydrationResult>>) => {
      if (result.kind === "local") {
        setData(result.data);
        setActiveSemesterCodeState(result.activeSemesterCode);
        setStorageMode("local");
        setAuthError(null);
        setHydrated(true);
        return;
      }

      if (result.kind === "unauthenticated") {
        setUserEmail(null);
        setStorageMode("supabase");
        setAuthError(null);
        setHydrated(true);
        if (pathname !== "/login") {
          router.replace("/login");
        }
        return;
      }

      if (result.kind === "auth_error") {
        setUserEmail(result.userEmail);
        setStorageMode("supabase");
        setAuthError(result.error);
        setHydrated(true);
        return;
      }

      setUserEmail(result.userEmail);
      setData(result.data);
      setActiveSemesterCodeState(result.activeSemesterCode);
      setStorageMode("supabase");
      setAuthError(null);
      setHydrated(true);
    },
    [pathname, router]
  );

  useEffect(() => {
    let cancelled = false;
    void fetchHydrationResult().then((result) => {
      if (!cancelled) {
        applyHydrationResult(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchHydrationResult, applyHydrationResult]);

  // Reage automaticamente a login/logout via @supabase/ssr
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        setUserEmail(session?.user?.email ?? null);
        void fetchHydrationResult().then(applyHydrationResult);
      } else if (event === "SIGNED_OUT") {
        setUserEmail(null);
        setAuthError(null);
        if (pathname !== "/login") {
          router.replace("/login");
          router.refresh();
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchHydrationResult, applyHydrationResult, pathname, router]);

  // Persiste alterações no localStorage apenas quando explicitamente em modo local
  useEffect(() => {
    if (!hydrated || storageMode !== "local") return;
    writeLocalState({ activeSemesterCode, data });
  }, [activeSemesterCode, data, hydrated, storageMode]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUserEmail(null);
    setAuthError(null);
    router.replace("/login");
    router.refresh();
  }, [router]);

  const setActiveSemesterCode = useCallback(
    (code: SemesterCode) => {
      setActiveSemesterCodeState(code);
      setData((prev) => ({
        ...prev,
        semesters: prev.semesters.map((s) => ({
          ...s,
          is_active: s.code === code,
        })),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        void (async () => {
          await supabase
            .from("semesters")
            .update({ is_active: false })
            .neq("code", code);
          await supabase
            .from("semesters")
            .update({ is_active: true })
            .eq("code", code);
        })();
      }
    },
    [storageMode]
  );

  const activeSemester = useMemo(() => {
    return (
      data.semesters.find((s) => s.code === activeSemesterCode) ??
      data.semesters[0]
    );
  }, [data.semesters, activeSemesterCode]);

  const getOfferingsForSemester = useCallback(
    (code: SemesterCode): SubjectOffering[] => {
      const semester = data.semesters.find((s) => s.code === code);
      const semesterId = semester?.id ?? SEMESTER_IDS[code];

      const offerings: SubjectOffering[] = [];
      for (const link of data.subjectSemesters) {
        if (link.semester_id !== semesterId) continue;
        const subject = data.subjects.find((s) => s.id === link.subject_id);
        if (!subject) continue;
        offerings.push({
          subject,
          link,
          semesterCode: code,
        });
      }

      return offerings.sort((a, b) => {
        if (a.subject.shift !== b.subject.shift) {
          return a.subject.shift === "manha" ? -1 : 1;
        }
        const aDay = a.link.weekly_schedule_json[0]?.day ?? 9;
        const bDay = b.link.weekly_schedule_json[0]?.day ?? 9;
        if (aDay !== bDay) return aDay - bDay;
        const aStart = a.link.weekly_schedule_json[0]?.start ?? "99:99";
        const bStart = b.link.weekly_schedule_json[0]?.start ?? "99:99";
        return aStart.localeCompare(bStart);
      });
    },
    [data.semesters, data.subjectSemesters, data.subjects]
  );

  const getSubjectById = useCallback(
    (id: string) => data.subjects.find((s) => s.id === id),
    [data.subjects]
  );

  const getSubjectLinks = useCallback(
    (subjectId: string) => {
      return data.subjectSemesters
        .filter((link) => link.subject_id === subjectId)
        .map((link) => {
          const semester = data.semesters.find(
            (s) => s.id === link.semester_id
          );
          return semester ? { link, semester } : null;
        })
        .filter(
          (item): item is { link: SubjectSemester; semester: Semester } =>
            item !== null
        )
        .sort((a, b) => a.semester.code.localeCompare(b.semester.code));
    },
    [data.semesters, data.subjectSemesters]
  );

  const moveSubjectToSemester = useCallback(
    async (subjectId: string, targetSemesterCode: SemesterCode) => {
      const subject = data.subjects.find((s) => s.id === subjectId);
      if (!subject || subject.periodicity === "anual") return;

      const targetSemester = data.semesters.find(
        (s) => s.code === targetSemesterCode
      );
      if (!targetSemester) return;

      const linkToMove = data.subjectSemesters.find(
        (l) => l.subject_id === subjectId
      );
      if (!linkToMove || linkToMove.semester_id === targetSemester.id) return;

      setData((prev) => ({
        ...prev,
        subjectSemesters: prev.subjectSemesters.map((link) =>
          link.id === linkToMove.id
            ? { ...link, semester_id: targetSemester.id }
            : link
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase
          .from("subject_semesters")
          .update({ semester_id: targetSemester.id })
          .eq("id", linkToMove.id);
      }
    },
    [data.semesters, data.subjectSemesters, data.subjects, storageMode]
  );

  const updateEnrollmentStatus = useCallback(
    async (subjectSemesterId: string, status: EnrollmentStatus) => {
      setData((prev) => ({
        ...prev,
        subjectSemesters: prev.subjectSemesters.map((link) =>
          link.id === subjectSemesterId
            ? { ...link, enrollment_status: status }
            : link
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase
          .from("subject_semesters")
          .update({ enrollment_status: status })
          .eq("id", subjectSemesterId);
      }
    },
    [storageMode]
  );

  const updateSubjectSemesterSchedule = useCallback(
    async (subjectSemesterId: string, slots: WeeklyScheduleSlot[]) => {
      const normalized = [...slots].sort((a, b) =>
        a.day !== b.day ? a.day - b.day : a.start.localeCompare(b.start)
      );

      setData((prev) => ({
        ...prev,
        subjectSemesters: prev.subjectSemesters.map((link) =>
          link.id === subjectSemesterId
            ? { ...link, weekly_schedule_json: normalized }
            : link
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase
          .from("subject_semesters")
          .update({ weekly_schedule_json: normalized })
          .eq("id", subjectSemesterId);
      }
    },
    [storageMode]
  );

  const addClassSession = useCallback(
    async (input: AddClassInput): Promise<ClassSession> => {
      const newClass: ClassSession = {
        id: generateLocalUuid(),
        subject_id: input.subjectId,
        title: input.title.trim(),
        scheduled_at: input.scheduledAt,
        duration_minutes: input.durationMinutes,
        class_type: input.classType,
        status: input.status,
        google_event_id: null,
        last_calendar_sync_at: null,
      };

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        const { data: inserted, error } = await supabase
          .from("classes")
          .insert({
            subject_id: newClass.subject_id,
            title: newClass.title,
            scheduled_at: newClass.scheduled_at,
            duration_minutes: newClass.duration_minutes,
            class_type: newClass.class_type,
            status: newClass.status,
          })
          .select("*")
          .single();

        if (error) {
          throw new Error(
            `Não foi possível salvar a aula no Supabase: ${error.message}`
          );
        }

        const saved = inserted as ClassSession;
        setData((prev) => ({
          ...prev,
          classes: [saved, ...prev.classes],
        }));
        return saved;
      }

      setData((prev) => ({
        ...prev,
        classes: [newClass, ...prev.classes],
      }));
      return newClass;
    },
    [storageMode]
  );

  const updateClassStatus = useCallback(
    async (classId: string, status: ClassStatus) => {
      setData((prev) => ({
        ...prev,
        classes: prev.classes.map((c) =>
          c.id === classId ? { ...c, status } : c
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase.from("classes").update({ status }).eq("id", classId);
      }
    },
    [storageMode]
  );

  const deleteClassSession = useCallback(
    async (classId: string) => {
      setData((prev) => ({
        ...prev,
        classes: prev.classes.filter((c) => c.id !== classId),
        notionNotes: prev.notionNotes.map((n) =>
          n.class_id === classId ? { ...n, class_id: null } : n
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase.from("classes").delete().eq("id", classId);
      }
    },
    [storageMode]
  );

  const updateTopicMastery = useCallback(
    async (topicId: string, status: MasteryStatus) => {
      setData((prev) => ({
        ...prev,
        syllabusTopics: prev.syllabusTopics.map((topic) =>
          topic.id === topicId ? { ...topic, mastery_status: status } : topic
        ),
      }));

      const supabase = getSupabaseBrowserClient();
      if (supabase && storageMode === "supabase") {
        await supabase
          .from("syllabus_topics")
          .update({ mastery_status: status })
          .eq("id", topicId);
      }
    },
    [storageMode]
  );

  const upsertNotionNote = useCallback(
    (note: NotionNote, updatedClassStatus?: ClassStatus) => {
      setData((prev) => {
        const exists = prev.notionNotes.some(
          (item) =>
            item.id === note.id || item.notion_page_id === note.notion_page_id
        );
        const notionNotes = exists
          ? prev.notionNotes.map((item) =>
              item.id === note.id || item.notion_page_id === note.notion_page_id
                ? note
                : item
            )
          : [note, ...prev.notionNotes];

        const classes =
          updatedClassStatus && note.class_id
            ? prev.classes.map((cls) =>
                cls.id === note.class_id
                  ? { ...cls, status: updatedClassStatus }
                  : cls
              )
            : prev.classes;

        return {
          ...prev,
          notionNotes,
          classes,
        };
      });
    },
    []
  );

  const refreshData = useCallback(async () => {
    const result = await fetchHydrationResult();
    applyHydrationResult(result);
  }, [fetchHydrationResult, applyHydrationResult]);

  const markEventsSynced = useCallback(
    (
      syncedEvents: Array<{ id: string; googleEventId: string }>,
      syncedAt: string
    ) => {
      const map = new Map(syncedEvents.map((e) => [e.id, e.googleEventId]));
      setData((prev) => ({
        ...prev,
        calendarEvents: prev.calendarEvents.map((event) => {
          const googleId = map.get(event.id);
          if (!googleId) return event;
          return {
            ...event,
            google_event_id: googleId,
            last_calendar_sync_at: syncedAt,
          };
        }),
      }));
    },
    []
  );

  const resetLocalState = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    }
    setData(INITIAL_MEDHUB_DATA);
    setActiveSemesterCodeState("2027.1");
  }, []);

  const value = useMemo<MedHubContextValue>(
    () => ({
      storageMode,
      hydrated,
      userEmail,
      authError,
      data,
      activeSemesterCode,
      activeSemester,
      setActiveSemesterCode,
      getOfferingsForSemester,
      getSubjectById,
      getSubjectLinks,
      moveSubjectToSemester,
      updateEnrollmentStatus,
      updateSubjectSemesterSchedule,
      addClassSession,
      updateClassStatus,
      deleteClassSession,
      updateTopicMastery,
      upsertNotionNote,
      refreshData,
      markEventsSynced,
      resetLocalState,
      signOut,
    }),
    [
      storageMode,
      hydrated,
      userEmail,
      authError,
      data,
      activeSemesterCode,
      activeSemester,
      setActiveSemesterCode,
      getOfferingsForSemester,
      getSubjectById,
      getSubjectLinks,
      moveSubjectToSemester,
      updateEnrollmentStatus,
      updateSubjectSemesterSchedule,
      addClassSession,
      updateClassStatus,
      deleteClassSession,
      updateTopicMastery,
      upsertNotionNote,
      refreshData,
      markEventsSynced,
      resetLocalState,
      signOut,
    ]
  );

  return (
    <MedHubContext.Provider value={value}>{children}</MedHubContext.Provider>
  );
}

export function useMedHub(): MedHubContextValue {
  const ctx = useContext(MedHubContext);
  if (!ctx) {
    throw new Error("useMedHub deve ser utilizado dentro de MedHubProvider.");
  }
  return ctx;
}
