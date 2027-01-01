import { z } from "zod";
import type { Semester, Subject, SubjectSemester } from "./types";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface SyllabusImportTopicNode {
  code?: string | null;
  title: string;
  children?: SyllabusImportTopicNode[];
}

export const syllabusTopicNodeSchema: z.ZodType<SyllabusImportTopicNode> =
  z.lazy(() =>
    z.object({
      code: z.string().trim().max(40).nullable().optional(),
      title: z
        .string()
        .trim()
        .min(1, "Informe o título do tema.")
        .max(240, "Título do tema muito longo."),
      children: z.array(syllabusTopicNodeSchema).optional(),
    })
  );

export const syllabusClassInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Informe o título da aula.")
    .max(240, "Título da aula muito longo."),
  date: z
    .string()
    .trim()
    .regex(ISO_DATE_REGEX, "Use o formato YYYY-MM-DD para a data da aula."),
  time: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Use o formato HH:mm para o horário.")
    .optional(),
  duration_minutes: z.coerce.number().int().min(15).max(480).optional(),
  class_type: z
    .enum(["teorica", "pratica", "ambulatorio", "seminario"])
    .default("teorica"),
  topic_titles: z.array(z.string().trim().min(1)).optional(),
});

export const syllabusImportantDateInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Informe o título da avaliação ou entrega.")
      .max(240, "Título muito longo."),
    event_type: z.enum(["prova", "trabalho", "seminario"]),
    start_date: z
      .string()
      .trim()
      .regex(ISO_DATE_REGEX, "Use o formato YYYY-MM-DD em start_date."),
    end_date: z
      .string()
      .trim()
      .regex(ISO_DATE_REGEX, "Use o formato YYYY-MM-DD em end_date.")
      .nullable()
      .optional(),
    assessment_weight: z.string().trim().max(80).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    semester_code: z.enum(["2027.1", "2027.2"]).nullable().optional(),
    sync_to_google: z.boolean().optional(),
  })
  .refine(
    (item) => !item.end_date || item.end_date >= item.start_date,
    "end_date não pode ser anterior a start_date."
  );

export const syllabusJsonInputSchema = z
  .object({
    topics: z.array(syllabusTopicNodeSchema).default([]),
    classes: z.array(syllabusClassInputSchema).optional().default([]),
    important_dates: z
      .array(syllabusImportantDateInputSchema)
      .default([]),
  })
  .refine(
    (data) =>
      data.topics.length > 0 ||
      data.classes.length > 0 ||
      data.important_dates.length > 0,
    "Informe ao menos um tema, uma aula prevista ou uma data importante."
  );

export const syllabusImportRequestSchema = z.object({
  topics: z.array(syllabusTopicNodeSchema).default([]),
  classes: z.array(syllabusClassInputSchema).default([]),
  important_dates: z.array(syllabusImportantDateInputSchema).default([]),
  sync_selected_to_google: z.boolean().default(true),
});

export type SyllabusClassInput = z.infer<typeof syllabusClassInputSchema>;
export type SyllabusImportantDateInput = z.infer<
  typeof syllabusImportantDateInputSchema
>;
export type SyllabusJsonInput = z.infer<typeof syllabusJsonInputSchema>;
export type SyllabusImportRequest = z.infer<typeof syllabusImportRequestSchema>;

export interface SyllabusImportApiResponse {
  ok: boolean;
  counts?: {
    topics: number;
    classes: number;
    provas: number;
    trabalhos: number;
    seminarios: number;
    totalDates: number;
  };
  createdEventIds?: string[];
  googleSync?: {
    created: number;
    updated: number;
    skipped: number;
    failed: number;
    total: number;
    error?: string;
  } | null;
  summary?: string;
  error?: string;
}

export function countTopicNodes(nodes: SyllabusImportTopicNode[]): number {
  let total = 0;
  for (const node of nodes) {
    total += 1;
    if (node.children?.length) {
      total += countTopicNodes(node.children);
    }
  }
  return total;
}

export function buildSyllabusPromptTemplate(
  subject: Subject,
  links: Array<{ link: SubjectSemester; semester: Semester }>
): string {
  const isAnnual = subject.periodicity === "anual";
  const semesterCodes = links.map((item) => item.semester.code);
  const defaultSemester = semesterCodes[0] ?? "2027.1";

  const exampleJson = {
    topics: [
      {
        code: "1",
        title: "Unidade 1 — Fundamentos e Abordagem Clínica",
        children: [
          {
            code: "1.1",
            title: "Fisiopatologia e apresentação clínica",
            children: [
              {
                code: "1.1.1",
                title: "Sinais de alarme e estratificação de risco",
              },
            ],
          },
          {
            code: "1.2",
            title: "Diagnóstico diferencial e exames complementares",
          },
        ],
      },
    ],
    classes: [
      {
        title: "Aula inaugural e revisão de casos",
        date: defaultSemester === "2027.2" ? "2027-08-03" : "2027-02-23",
        time: subject.shift === "manha" ? "08:00" : "14:10",
        duration_minutes: 100,
        class_type: "teorica",
        topic_titles: ["Fisiopatologia e apresentação clínica"],
      },
    ],
    important_dates: [
      {
        title: "Prova Teórica 1 (P1)",
        event_type: "prova",
        start_date: defaultSemester === "2027.2" ? "2027-09-21" : "2027-04-15",
        assessment_weight: "35%",
        description: "Conteúdo da Unidade 1.",
        semester_code: defaultSemester,
      },
      {
        title: "Entrega de Estudo de Caso Clínico",
        event_type: "trabalho",
        start_date: defaultSemester === "2027.2" ? "2027-10-19" : "2027-05-13",
        assessment_weight: "15%",
        description: "Envio via Moodle até 23h59.",
        semester_code: defaultSemester,
      },
      {
        title: "Seminário Integrador de Casos",
        event_type: "seminario",
        start_date: defaultSemester === "2027.2" ? "2027-11-16" : "2027-06-03",
        assessment_weight: "15%",
        description: "Apresentação em grupo.",
        semester_code: isAnnual ? "2027.2" : defaultSemester,
      },
    ],
  };

  return [
    `Extraia o Plano de Ensino de 2027 da disciplina "${subject.name}" (${subject.code} — ${subject.department}, UFCSPA) e retorne APENAS um JSON válido seguindo exatamente o formato abaixo.`,
    "",
    "Regras importantes:",
    "- Use datas no formato ISO YYYY-MM-DD.",
    "- `topics` pode ter hierarquia (unidade -> tema -> subtema) usando `children`.",
    "- `classes` é opcional; use `class_type` entre: teorica | pratica | ambulatorio | seminario.",
    "- `important_dates` deve listar todas as provas, trabalhos e seminários com `event_type` entre: prova | trabalho | seminario.",
    isAnnual
      ? "- Esta disciplina é ANUAL (2027.1 e 2027.2): preencha `semester_code` como \"2027.1\" ou \"2027.2\" em cada item de `important_dates`."
      : `- Preencha \`semester_code\` como "${defaultSemester}" em \`important_dates\`.`,
    "- Inclua `assessment_weight` (ex.: \"30%\", \"2,0 pts\") quando constar no plano.",
    "",
    "Modelo JSON:",
    JSON.stringify(exampleJson, null, 2),
  ].join("\n");
}
