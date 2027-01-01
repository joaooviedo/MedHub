import type { BlockObjectRequest } from "@notionhq/client/build/src/api-endpoints";
import type { NotionTemplateId } from "./types";

export const NOTION_TEMPLATE_IDS = [
  "livre",
  "clinico",
  "diagnostico_farmaco",
  "conceitual_procedimental",
] as const satisfies readonly NotionTemplateId[];

export interface NotionTemplateMetadata {
  id: NotionTemplateId;
  name: string;
  shortLabel: string;
  description: string;
  sections: readonly string[];
}

export interface NotionTemplateTopicInput {
  code?: string | null;
  title: string;
}

export const NOTION_TEMPLATES: readonly NotionTemplateMetadata[] = [
  {
    id: "livre",
    name: "Livre — Slides / Gemini Notebook",
    shortLabel: "Livre",
    description:
      "Estrutura enxuta pronta para colar resumos gerados a partir dos slides ou do Gemini Notebook.",
    sections: ["Tópicos da Aula", "Dúvidas e Pontos de Prova"],
  },
  {
    id: "clinico",
    name: "Clínico",
    shortLabel: "Clínico",
    description:
      "Roteiro estruturado para disciplinas clínicas: fisiopatologia, quadro clínico, diagnóstico e conduta.",
    sections: [
      "Objetivos e Pontos-Chave",
      "Fisiopatologia / Mecanismo",
      "Quadro Clínico e Diagnóstico",
      "Conduta e Tratamento",
      "Dúvidas e Pegadinhas de Prova",
    ],
  },
  {
    id: "diagnostico_farmaco",
    name: "Farmaco & Diagnóstico",
    shortLabel: "Farmaco & Diagnóstico",
    description:
      "Focado em mecanismo, indicações, achados-chave, interpretação, efeitos adversos e interações.",
    sections: [
      "Princípio / Mecanismo",
      "Indicações ou Achados-Chave",
      "Interpretação / Efeitos Adversos e Interações",
      "Aplicação Clínica",
      "Dúvidas e Pontos de Prova",
    ],
  },
  {
    id: "conceitual_procedimental",
    name: "Conceitual / Procedimental",
    shortLabel: "Conceitual / Procedimental",
    description:
      "Ideal para fundamentos, passo a passo, critérios, normas, cuidados e aplicações práticas.",
    sections: [
      "Fundamentos ou Passo a Passo",
      "Critérios / Normas / Cuidados",
      "Aplicações e Casos",
      "Dúvidas e Pontos de Prova",
    ],
  },
] as const;

const RECOMMENDED_TEMPLATE_BY_SUBJECT_CODE: Record<string, NotionTemplateId> = {
  // Clínico
  MED05008: "clinico",
  MED05009: "clinico",
  MED05010: "clinico",
  MED05011: "clinico",
  MED05007: "clinico",
  XMED05001: "clinico",
  XMED05002: "clinico",
  // Farmaco & Diagnóstico
  MED05002: "diagnostico_farmaco",
  MED05001: "diagnostico_farmaco",
  MED05003: "diagnostico_farmaco",
  // Conceitual / Procedimental
  MED05006: "conceitual_procedimental",
  MED05005: "conceitual_procedimental",
  MED05004: "conceitual_procedimental",
};

export const SYLLABUS_CALLOUT_TITLE = "Temas do Plano de Ensino vinculados";

const EMPTY_TOPICS_PLACEHOLDER =
  "Nenhum tema do Plano de Ensino vinculado a esta aula ainda.";

/**
 * Retorna o template sugerido conforme o código da disciplina (usado apenas
 * para exibir o badge "Sugerido", mantendo `livre` como opção principal).
 */
export function getRecommendedTemplate(subjectCode: string): NotionTemplateId {
  const normalized = subjectCode.trim().toUpperCase();
  return RECOMMENDED_TEMPLATE_BY_SUBJECT_CODE[normalized] ?? "livre";
}

export function getNotionTemplateMeta(
  templateId: NotionTemplateId
): NotionTemplateMetadata {
  return (
    NOTION_TEMPLATES.find((template) => template.id === templateId) ??
    NOTION_TEMPLATES[0]
  );
}

function splitIntoNotionChunks(text: string, maxLength = 1800): string[] {
  if (text.length <= maxLength) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLength) {
    let cut = remaining.lastIndexOf("\n", maxLength);
    if (cut < Math.floor(maxLength * 0.5)) {
      cut = maxLength;
    }
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}

function formatTopicLine(topic: NotionTemplateTopicInput): string {
  const code = topic.code?.trim();
  const title = topic.title.trim();
  return code ? `• ${code} — ${title}` : `• ${title}`;
}

/**
 * Constrói os blocos Notion em pt-BR para o template selecionado,
 * sempre começando com um Callout listando os Temas do Plano de Ensino vinculados.
 */
export function buildNotionTemplateBlocks(
  templateId: NotionTemplateId,
  topics: NotionTemplateTopicInput[]
): BlockObjectRequest[] {
  const meta = getNotionTemplateMeta(templateId);

  const topicsBody =
    topics.length > 0
      ? `\n${topics.map(formatTopicLine).join("\n")}`
      : `\n${EMPTY_TOPICS_PLACEHOLDER}`;

  const calloutRichText = [
    {
      type: "text" as const,
      text: { content: SYLLABUS_CALLOUT_TITLE },
      annotations: { bold: true },
    },
    ...splitIntoNotionChunks(topicsBody).map((chunk) => ({
      type: "text" as const,
      text: { content: chunk },
    })),
  ];

  const blocks: BlockObjectRequest[] = [
    {
      object: "block",
      type: "callout",
      callout: {
        icon: {
          type: "emoji",
          emoji: "📚",
        },
        color: "gray_background",
        rich_text: calloutRichText,
      },
    },
  ];

  for (const heading of meta.sections) {
    blocks.push({
      object: "block",
      type: "heading_2",
      heading_2: {
        rich_text: [
          {
            type: "text",
            text: { content: heading },
          },
        ],
      },
    });
    blocks.push({
      object: "block",
      type: "paragraph",
      paragraph: {
        rich_text: [],
      },
    });
  }

  return blocks;
}

function normalizeForComparison(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const KNOWN_TEMPLATE_HEADINGS = new Set(
  NOTION_TEMPLATES.flatMap((template) =>
    template.sections.map((section) => normalizeForComparison(section))
  )
);

const NORMALIZED_CALLOUT_TITLE = normalizeForComparison(SYLLABUS_CALLOUT_TITLE);
const NORMALIZED_EMPTY_TOPICS = normalizeForComparison(EMPTY_TOPICS_PLACEHOLDER);

/**
 * Detecta se o Markdown sincronizado do Notion já possui conteúdo real preenchido
 * além da estrutura inicial do template (Callout de temas + H2 vazios).
 */
export function hasSubstantiveContentBeyondTemplate(markdown: string): boolean {
  if (!markdown.trim()) return false;

  const lines = markdown.split(/\r?\n/);
  const substantiveLines: string[] = [];
  let inSyllabusCallout = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      inSyllabusCallout = false;
      continue;
    }

    // Ignora o callout inicial gerado pelo MedHub com os temas do plano de ensino
    if (trimmed.startsWith(">")) {
      const normalizedQuote = normalizeForComparison(
        trimmed.replace(/^>+\s*/, "").replace(/\*\*/g, "")
      );
      if (normalizedQuote.includes(NORMALIZED_CALLOUT_TITLE)) {
        inSyllabusCallout = true;
        continue;
      }
      if (inSyllabusCallout) {
        continue;
      }
    } else {
      inSyllabusCallout = false;
    }

    // Ignora divisores puros
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    // Ignora cabeçalhos H2 exatos dos templates iniciais
    const h2Match = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (h2Match) {
      const normalizedHeading = normalizeForComparison(h2Match[1]);
      if (KNOWN_TEMPLATE_HEADINGS.has(normalizedHeading)) {
        continue;
      }
    }

    const normalizedLine = normalizeForComparison(trimmed);
    if (
      normalizedLine === NORMALIZED_CALLOUT_TITLE ||
      normalizedLine === NORMALIZED_EMPTY_TOPICS
    ) {
      continue;
    }

    substantiveLines.push(trimmed);
  }

  const stripped = substantiveLines
    .join(" ")
    .replace(/[#*_`>~|\-[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return stripped.length >= 10;
}
