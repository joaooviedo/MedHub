import crypto from "node:crypto";
import {
  Client,
  isFullBlock,
  isFullDataSource,
  isFullDatabase,
  isFullPage,
  isNotionClientError,
  APIResponseError,
} from "@notionhq/client";
import type {
  BlockObjectResponse,
  CreatePageParameters,
  RichTextItemResponse,
} from "@notionhq/client/build/src/api-endpoints";
import {
  buildNotionTemplateBlocks,
  hasSubstantiveContentBeyondTemplate,
  type NotionTemplateTopicInput,
} from "./notion-templates";
import type {
  ClassSession,
  NotionStatusResponse,
  NotionTemplateId,
  SemesterCode,
  Subject,
} from "./types";

const NOTION_STATUS_TIMEOUT_MS = 8_000;
const NOTION_OPERATION_TIMEOUT_MS = 15_000;
const MAX_BLOCK_RECURSION_DEPTH = 6;

interface NotionConfigOk {
  ok: true;
  apiKey: string;
  databaseId: string;
}

interface NotionConfigError {
  ok: false;
  configured: boolean;
  error: string;
}

type NotionConfigResult = NotionConfigOk | NotionConfigError;

interface DatabasePropertyMeta {
  type: string;
  options?: string[];
}

interface ResolvedDatabaseSchema {
  databaseTitle: string | null;
  dataSourceId: string | null;
  properties: Record<string, DatabasePropertyMeta>;
}

/**
 * Normaliza um ID do Notion (32 caracteres hexadecimais, UUID com hífens ou URL)
 * para o formato UUID padrão `8-4-4-4-12`.
 */
export function normalizeNotionUuid(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Tenta extrair o último bloco de 32 hex (com ou sem hífens) de uma URL ou string direta
  const directCompact = trimmed.replace(/-/g, "");
  if (/^[0-9a-fA-F]{32}$/.test(directCompact)) {
    const hex = directCompact.toLowerCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  const urlMatch = trimmed.match(
    /([0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12})(?:[?#].*)?$/
  );
  if (urlMatch?.[1]) {
    const hex = urlMatch[1].replace(/-/g, "").toLowerCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return null;
}

export function compactNotionUuid(uuid: string): string {
  return uuid.replace(/-/g, "").toLowerCase();
}

export function getNotionConfig(): NotionConfigResult {
  const apiKey = process.env.NOTION_API_KEY?.trim() ?? "";
  const rawDatabaseId = process.env.NOTION_DATABASE_ID?.trim() ?? "";

  if (!apiKey && !rawDatabaseId) {
    return {
      ok: false,
      configured: false,
      error:
        "Integração com o Notion não configurada (defina NOTION_API_KEY e NOTION_DATABASE_ID).",
    };
  }

  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      error: "Variável NOTION_API_KEY não configurada no servidor.",
    };
  }

  if (!rawDatabaseId) {
    return {
      ok: false,
      configured: false,
      error: "Variável NOTION_DATABASE_ID não configurada no servidor.",
    };
  }

  const databaseId = normalizeNotionUuid(rawDatabaseId);
  if (!databaseId) {
    return {
      ok: false,
      configured: true,
      error:
        "NOTION_DATABASE_ID inválido. Informe um UUID de 32 caracteres (com ou sem hífens).",
    };
  }

  return {
    ok: true,
    apiKey,
    databaseId,
  };
}

function createNotionClient(apiKey: string, timeoutMs: number): Client {
  return new Client({
    auth: apiKey,
    timeoutMs,
  });
}

function formatNotionError(err: unknown, timeoutSeconds?: number): string {
  if (err instanceof APIResponseError) {
    if (err.status === 401) {
      return "Token do Notion inválido ou revogado (HTTP 401). Verifique NOTION_API_KEY.";
    }
    if (err.status === 403) {
      return "A integração do Notion não tem permissão para acessar esta database (HTTP 403). Compartilhe a database com a integração.";
    }
    if (err.status === 404) {
      return "Database ou página não encontrada no Notion (HTTP 404). Verifique NOTION_DATABASE_ID e o compartilhamento com a integração.";
    }
    if (err.status === 429) {
      return "Limite de requisições da API do Notion atingido (HTTP 429). Tente novamente em instantes.";
    }
    return `Erro da API do Notion (HTTP ${err.status}): ${err.message}`;
  }

  if (isNotionClientError(err)) {
    if (err.code === "notionhq_client_request_timeout") {
      return `Tempo limite de ${timeoutSeconds ?? 8}s excedido ao conectar ao Notion.`;
    }
    return `Erro do cliente Notion: ${err.message}`;
  }

  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    if (
      err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      lower.includes("timeout")
    ) {
      return `Tempo limite de ${timeoutSeconds ?? 8}s excedido ao conectar ao Notion.`;
    }
    return `Erro ao comunicar com o Notion: ${err.message}`;
  }

  return "Erro inesperado ao comunicar com o Notion.";
}

function extractPropertiesMeta(
  rawProperties: Record<string, unknown> | undefined
): Record<string, DatabasePropertyMeta> {
  if (!rawProperties) return {};
  const result: Record<string, DatabasePropertyMeta> = {};

  for (const [name, value] of Object.entries(rawProperties)) {
    if (!value || typeof value !== "object") continue;
    const record = value as Record<string, unknown>;
    const type = typeof record.type === "string" ? record.type : "";
    if (!type) continue;

    const typedConfig = record[type];
    let options: string[] | undefined;
    if (
      typedConfig &&
      typeof typedConfig === "object" &&
      Array.isArray((typedConfig as Record<string, unknown>).options)
    ) {
      options = ((typedConfig as Record<string, unknown>).options as Array<{ name?: string }>)
        .map((opt) => (typeof opt?.name === "string" ? opt.name : ""))
        .filter(Boolean);
    }

    result[name] = { type, options };
  }

  return result;
}

async function resolveDatabaseSchema(
  notion: Client,
  databaseId: string
): Promise<ResolvedDatabaseSchema> {
  const db = await notion.databases.retrieve({ database_id: databaseId });

  if (!isFullDatabase(db)) {
    return {
      databaseTitle: null,
      dataSourceId: null,
      properties: {},
    };
  }

  let databaseTitle =
    db.title
      .map((item) => item.plain_text)
      .join("")
      .trim() || null;

  const firstDataSource = db.data_sources?.[0] ?? null;
  let properties: Record<string, DatabasePropertyMeta> = {};

  if (firstDataSource?.id) {
    if (!databaseTitle && firstDataSource.name?.trim()) {
      databaseTitle = firstDataSource.name.trim();
    }

    try {
      const ds = await notion.dataSources.retrieve({
        data_source_id: firstDataSource.id,
      });
      if (isFullDataSource(ds)) {
        const dsTitle = ds.title
          .map((item) => item.plain_text)
          .join("")
          .trim();
        if (!databaseTitle && dsTitle) {
          databaseTitle = dsTitle;
        }
        properties = extractPropertiesMeta(
          ds.properties as unknown as Record<string, unknown>
        );
      }
    } catch {
      // Se dataSources.retrieve falhar, ainda conseguimos usar os metadados básicos da database
    }
  }

  // Fallback para respostas legadas onde properties vem direto na database
  if (
    Object.keys(properties).length === 0 &&
    "properties" in db &&
    db.properties &&
    typeof db.properties === "object"
  ) {
    properties = extractPropertiesMeta(
      db.properties as unknown as Record<string, unknown>
    );
  }

  return {
    databaseTitle,
    dataSourceId: firstDataSource?.id ?? null,
    properties,
  };
}

/**
 * Testa a conectividade com a database configurada do Notion com timeout de 8s.
 */
export async function testNotionConnection(): Promise<NotionStatusResponse> {
  const config = getNotionConfig();
  if (!config.ok) {
    return {
      connected: false,
      configured: config.configured,
      databaseTitle: null,
      error: config.error,
    };
  }

  const notion = createNotionClient(config.apiKey, NOTION_STATUS_TIMEOUT_MS);

  try {
    const schema = await resolveDatabaseSchema(notion, config.databaseId);
    return {
      connected: true,
      configured: true,
      databaseTitle: schema.databaseTitle ?? "Database Notion",
    };
  } catch (err) {
    return {
      connected: false,
      configured: true,
      databaseTitle: null,
      error: formatNotionError(err, 8),
    };
  }
}

function formatIsoDateInSaoPaulo(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoString.trim())) {
    return isoString.trim();
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;

  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback para prefixo UTC
  }

  return date.toISOString().slice(0, 10);
}

function resolveSemesterSelectValue(
  semesterCode: SemesterCode | string,
  options?: string[]
): string {
  const trimmed = semesterCode.trim();
  if (!options || options.length === 0) {
    return trimmed;
  }

  if (options.includes(trimmed)) {
    return trimmed;
  }

  const slashVariant = trimmed.replace(".", "/");
  if (options.includes(slashVariant)) {
    return slashVariant;
  }

  const dotVariant = trimmed.replace("/", ".");
  if (options.includes(dotVariant)) {
    return dotVariant;
  }

  return trimmed;
}

function buildTextOrSelectProperty(
  value: string,
  meta: DatabasePropertyMeta | undefined,
  defaultType: "rich_text" | "select" | "status"
): NonNullable<CreatePageParameters["properties"]>[string] {
  const targetType = meta?.type || defaultType;

  if (targetType === "select") {
    return { select: { name: value } };
  }

  if (targetType === "status") {
    return { status: { name: value } };
  }

  return {
    rich_text: [{ type: "text", text: { content: value } }],
  };
}

export interface CreateClassSummaryPageInput {
  classItem: Pick<ClassSession, "id" | "title" | "scheduled_at">;
  subject: Pick<Subject, "code" | "name">;
  semesterCode: SemesterCode | string;
  topics: NotionTemplateTopicInput[];
  templateId: NotionTemplateId;
}

export interface CreateClassSummaryPageResult {
  notionPageId: string;
  notionUrl: string;
  markdownContent: string;
  contentHash: string;
}

/**
 * Cria uma página de resumo para uma aula na database configurada do Notion,
 * preenchendo propriedades e populando o corpo com o template escolhido.
 */
export async function createClassSummaryPage(
  input: CreateClassSummaryPageInput
): Promise<CreateClassSummaryPageResult> {
  const config = getNotionConfig();
  if (!config.ok) {
    throw new Error(config.error);
  }

  const notion = createNotionClient(config.apiKey, NOTION_OPERATION_TIMEOUT_MS);
  const schema = await resolveDatabaseSchema(notion, config.databaseId);

  const properties: NonNullable<CreatePageParameters["properties"]> = {};
  const hasSchemaProps = Object.keys(schema.properties).length > 0;

  // 1. Nome (propriedade de título — prioriza "Nome", ou fallback para a coluna title da database)
  const titlePropName =
    schema.properties["Nome"]?.type === "title"
      ? "Nome"
      : Object.entries(schema.properties).find(([, meta]) => meta.type === "title")?.[0] ??
        "Nome";

  properties[titlePropName] = {
    title: [
      {
        type: "text",
        text: { content: input.classItem.title.trim() || "Resumo de Aula" },
      },
    ],
  };

  // 2. Disciplina (`${subject.code} — ${subject.name}`)
  const disciplinaValue = `${input.subject.code} — ${input.subject.name}`;
  if (!hasSchemaProps || schema.properties["Disciplina"]) {
    properties["Disciplina"] = buildTextOrSelectProperty(
      disciplinaValue,
      schema.properties["Disciplina"],
      "rich_text"
    );
  }

  // 3. Semestre (respeita opções existentes como "2027/1" ou "2027.1")
  if (!hasSchemaProps || schema.properties["Semestre"]) {
    const semMeta = schema.properties["Semestre"];
    const semValue = resolveSemesterSelectValue(
      input.semesterCode,
      semMeta?.options
    );
    properties["Semestre"] = buildTextOrSelectProperty(
      semValue,
      semMeta,
      "select"
    );
  }

  // 4. Data da Aula (quando existir)
  const formattedClassDate = formatIsoDateInSaoPaulo(input.classItem.scheduled_at);
  if (formattedClassDate && (!hasSchemaProps || schema.properties["Data da Aula"])) {
    properties["Data da Aula"] = {
      date: { start: formattedClassDate },
    };
  }

  // 5. Status ("Rascunho")
  if (!hasSchemaProps || schema.properties["Status"]) {
    properties["Status"] = buildTextOrSelectProperty(
      "Rascunho",
      schema.properties["Status"],
      "select"
    );
  }

  // 6. MedHub Class ID
  if (!hasSchemaProps || schema.properties["MedHub Class ID"]) {
    properties["MedHub Class ID"] = buildTextOrSelectProperty(
      input.classItem.id,
      schema.properties["MedHub Class ID"],
      "rich_text"
    );
  }

  const children = buildNotionTemplateBlocks(input.templateId, input.topics);

  const parent: CreatePageParameters["parent"] = schema.dataSourceId
    ? { type: "data_source_id", data_source_id: schema.dataSourceId }
    : { type: "database_id", database_id: config.databaseId };

  let createdPage;
  try {
    createdPage = await notion.pages.create({
      parent,
      properties,
      children,
    });
  } catch (err) {
    throw new Error(formatNotionError(err, 15));
  }

  const notionPageId = normalizeNotionUuid(createdPage.id) ?? createdPage.id;
  const notionUrl =
    isFullPage(createdPage) && createdPage.url
      ? createdPage.url
      : `https://www.notion.so/${compactNotionUuid(notionPageId)}`;

  // Lê imediatamente o Markdown renderizado pelo mesmo conversor para que o content_hash inicial seja consistente
  try {
    const synced = await syncNotionPageMarkdown(notionPageId);
    return {
      notionPageId,
      notionUrl,
      markdownContent: synced.markdown,
      contentHash: synced.contentHash,
    };
  } catch {
    const fallbackMarkdown = "";
    return {
      notionPageId,
      notionUrl,
      markdownContent: fallbackMarkdown,
      contentHash: computeContentHash(fallbackMarkdown),
    };
  }
}

// ============================================================================
// Conversor Recursivo de Blocos Notion -> Markdown
// ============================================================================

export function computeContentHash(markdown: string): string {
  return crypto.createHash("sha256").update(markdown, "utf8").digest("hex");
}

function escapeTableCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function richTextToMarkdown(items: RichTextItemResponse[] | undefined): string {
  if (!items || items.length === 0) return "";

  return items
    .map((item) => {
      if (item.type === "equation") {
        const expr = item.equation.expression.trim();
        return expr ? `$${expr}$` : "";
      }

      const rawText = item.plain_text ?? "";
      if (!rawText) return "";

      // Preserva espaços externos fora dos delimitadores de negrito/itálico
      const leadingSpaces = rawText.match(/^\s*/)?.[0] ?? "";
      const trailingSpaces = rawText.match(/\s*$/)?.[0] ?? "";
      const core = rawText.trim();
      if (!core) return rawText;

      const ann = item.annotations;
      let formatted = core;

      if (ann.code) {
        const fence = formatted.includes("`") ? "``" : "`";
        formatted = `${fence}${formatted}${fence}`;
      } else {
        if (ann.bold) formatted = `**${formatted}**`;
        if (ann.italic) formatted = `*${formatted}*`;
        if (ann.strikethrough) formatted = `~~${formatted}~~`;
      }

      if (item.href) {
        formatted = `[${formatted}](${item.href})`;
      }

      return `${leadingSpaces}${formatted}${trailingSpaces}`;
    })
    .join("");
}

async function listAllChildBlocks(
  notion: Client,
  blockId: string
): Promise<BlockObjectResponse[]> {
  const blocks: BlockObjectResponse[] = [];
  let cursor: string | undefined;

  do {
    const response = await notion.blocks.children.list({
      block_id: blockId,
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });

    for (const item of response.results) {
      if (isFullBlock(item)) {
        blocks.push(item);
      }
    }

    cursor =
      response.has_more && response.next_cursor
        ? response.next_cursor
        : undefined;
  } while (cursor);

  return blocks;
}

function indentLines(text: string, prefix: string): string {
  return text
    .split("\n")
    .map((line) => (line.trim() ? `${prefix}${line}` : prefix.trimEnd()))
    .join("\n");
}

function prefixBlockquote(text: string): string {
  return text
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

async function convertTableBlock(
  notion: Client,
  block: Extract<BlockObjectResponse, { type: "table" }>
): Promise<string> {
  const rows = await listAllChildBlocks(notion, block.id);
  const tableRows = rows.filter(
    (row): row is Extract<BlockObjectResponse, { type: "table_row" }> =>
      row.type === "table_row"
  );

  if (tableRows.length === 0) return "";

  const matrix = tableRows.map((row) =>
    row.table_row.cells.map((cell) => escapeTableCell(richTextToMarkdown(cell)))
  );

  const colCount = Math.max(
    block.table.table_width,
    ...matrix.map((r) => r.length)
  );
  if (colCount === 0) return "";

  const normalizeRow = (row: string[]) => {
    const padded = [...row];
    while (padded.length < colCount) padded.push("");
    return `| ${padded.join(" | ")} |`;
  };

  const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;

  if (block.table.has_column_header) {
    const header = normalizeRow(matrix[0]);
    const body = matrix.slice(1).map(normalizeRow);
    return [header, separator, ...body].join("\n");
  }

  // Sem cabeçalho explícito: usa primeira linha como cabeçalho GFM válido
  const header = normalizeRow(matrix[0]);
  const body = matrix.slice(1).map(normalizeRow);
  return [header, separator, ...body].join("\n");
}

async function convertBlocksToMarkdown(
  notion: Client,
  blocks: BlockObjectResponse[],
  depth = 0
): Promise<string> {
  const chunks: string[] = [];
  let numberedCounter = 0;

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];

    if (block.type !== "numbered_list_item") {
      numberedCounter = 0;
    }

    const fetchChildrenMarkdown = async (): Promise<string> => {
      if (!block.has_children || depth >= MAX_BLOCK_RECURSION_DEPTH) {
        return "";
      }
      const childBlocks = await listAllChildBlocks(notion, block.id);
      return convertBlocksToMarkdown(notion, childBlocks, depth + 1);
    };

    switch (block.type) {
      case "heading_1": {
        const text = richTextToMarkdown(block.heading_1.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const piece = [text ? `# ${text}` : "", childrenMd]
          .filter(Boolean)
          .join("\n\n");
        if (piece) chunks.push(piece);
        break;
      }

      case "heading_2": {
        const text = richTextToMarkdown(block.heading_2.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const piece = [text ? `## ${text}` : "", childrenMd]
          .filter(Boolean)
          .join("\n\n");
        if (piece) chunks.push(piece);
        break;
      }

      case "heading_3": {
        const text = richTextToMarkdown(block.heading_3.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const piece = [text ? `### ${text}` : "", childrenMd]
          .filter(Boolean)
          .join("\n\n");
        if (piece) chunks.push(piece);
        break;
      }

      case "paragraph": {
        const text = richTextToMarkdown(block.paragraph.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const piece = [text, childrenMd ? indentLines(childrenMd, "  ") : ""]
          .filter(Boolean)
          .join("\n");
        if (piece) chunks.push(piece);
        break;
      }

      case "bulleted_list_item": {
        const text = richTextToMarkdown(block.bulleted_list_item.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const line = `- ${text}`;
        const piece = childrenMd
          ? `${line}\n${indentLines(childrenMd, "  ")}`
          : line;
        chunks.push(piece);
        break;
      }

      case "numbered_list_item": {
        numberedCounter += 1;
        const text = richTextToMarkdown(block.numbered_list_item.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const line = `${numberedCounter}. ${text}`;
        const piece = childrenMd
          ? `${line}\n${indentLines(childrenMd, "   ")}`
          : line;
        chunks.push(piece);
        break;
      }

      case "to_do": {
        const text = richTextToMarkdown(block.to_do.rich_text).trim();
        const checked = block.to_do.checked ? "x" : " ";
        const childrenMd = await fetchChildrenMarkdown();
        const line = `- [${checked}] ${text}`;
        const piece = childrenMd
          ? `${line}\n${indentLines(childrenMd, "  ")}`
          : line;
        chunks.push(piece);
        break;
      }

      case "toggle": {
        const text = richTextToMarkdown(block.toggle.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const header = text ? `- **▸ ${text}**` : "- **▸ Detalhes**";
        const piece = childrenMd
          ? `${header}\n${indentLines(childrenMd, "  ")}`
          : header;
        chunks.push(piece);
        break;
      }

      case "callout": {
        const iconEmoji =
          block.callout.icon?.type === "emoji" ? `${block.callout.icon.emoji} ` : "";
        const text = richTextToMarkdown(block.callout.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const combined = [text ? `${iconEmoji}${text}` : iconEmoji.trim(), childrenMd]
          .filter(Boolean)
          .join("\n\n");
        if (combined) {
          chunks.push(prefixBlockquote(combined));
        }
        break;
      }

      case "quote": {
        const text = richTextToMarkdown(block.quote.rich_text).trim();
        const childrenMd = await fetchChildrenMarkdown();
        const combined = [text, childrenMd].filter(Boolean).join("\n\n");
        if (combined) {
          chunks.push(prefixBlockquote(combined));
        }
        break;
      }

      case "table": {
        const tableMd = await convertTableBlock(notion, block);
        if (tableMd) chunks.push(tableMd);
        break;
      }

      case "code": {
        const codeText = block.code.rich_text.map((t) => t.plain_text).join("");
        const lang =
          block.code.language && block.code.language !== "plain text"
            ? block.code.language
            : "";
        const caption = richTextToMarkdown(block.code.caption).trim();
        const fenced = `\`\`\`${lang}\n${codeText}\n\`\`\``;
        chunks.push(caption ? `${fenced}\n*${caption}*` : fenced);
        break;
      }

      case "divider": {
        chunks.push("---");
        break;
      }

      case "equation": {
        const expr = block.equation.expression.trim();
        if (expr) {
          chunks.push(`$$\n${expr}\n$$`);
        }
        break;
      }

      case "image": {
        const url =
          block.image.type === "external"
            ? block.image.external.url
            : block.image.file.url;
        const caption = richTextToMarkdown(block.image.caption).trim() || "Imagem";
        if (url) {
          chunks.push(`![${caption}](${url})`);
        }
        break;
      }

      case "bookmark": {
        const caption = richTextToMarkdown(block.bookmark.caption).trim();
        const url = block.bookmark.url;
        if (url) {
          chunks.push(`[${caption || url}](${url})`);
        }
        break;
      }

      case "link_preview": {
        const url = block.link_preview.url;
        if (url) chunks.push(`[${url}](${url})`);
        break;
      }

      case "embed": {
        const caption = richTextToMarkdown(block.embed.caption).trim();
        const url = block.embed.url;
        if (url) chunks.push(`[${caption || url}](${url})`);
        break;
      }

      case "file": {
        const url =
          block.file.type === "external" ? block.file.external.url : block.file.file.url;
        const label =
          richTextToMarkdown(block.file.caption).trim() ||
          block.file.name ||
          "Arquivo anexado";
        if (url) chunks.push(`[${label}](${url})`);
        break;
      }

      case "pdf": {
        const url =
          block.pdf.type === "external" ? block.pdf.external.url : block.pdf.file.url;
        const label = richTextToMarkdown(block.pdf.caption).trim() || "Documento PDF";
        if (url) chunks.push(`[${label}](${url})`);
        break;
      }

      case "child_page": {
        if (block.child_page.title.trim()) {
          chunks.push(`📄 **${block.child_page.title.trim()}**`);
        }
        break;
      }

      case "child_database": {
        if (block.child_database.title.trim()) {
          chunks.push(`🗂️ **${block.child_database.title.trim()}**`);
        }
        break;
      }

      case "column_list":
      case "column":
      case "synced_block": {
        const childrenMd = await fetchChildrenMarkdown();
        if (childrenMd) chunks.push(childrenMd);
        break;
      }

      default:
        break;
    }
  }

  // Junta itens consecutivos de lista com quebra simples e blocos distintos com linha em branco
  const output: string[] = [];
  for (let i = 0; i < chunks.length; i += 1) {
    const current = chunks[i];
    const prev = chunks[i - 1];
    const isList = (s: string) => /^(- |\d+\. )/.test(s);

    if (i === 0) {
      output.push(current);
    } else if (prev && isList(prev) && isList(current)) {
      output.push(`\n${current}`);
    } else {
      output.push(`\n\n${current}`);
    }
  }

  return output.join("").trim();
}

export interface SyncNotionPageResult {
  notionPageId: string;
  markdown: string;
  contentHash: string;
  hasSubstantiveContent: boolean;
}

/**
 * Busca o conteúdo completo de uma página do Notion, converte recursivamente
 * para Markdown e calcula o SHA-256 (`contentHash`) para detectar mudanças reais.
 */
export async function syncNotionPageMarkdown(
  notionPageId: string
): Promise<SyncNotionPageResult> {
  const apiKey = process.env.NOTION_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Variável NOTION_API_KEY não configurada no servidor.");
  }

  const normalizedId = normalizeNotionUuid(notionPageId);
  if (!normalizedId) {
    throw new Error("ID da página do Notion inválido.");
  }

  const notion = createNotionClient(apiKey, NOTION_OPERATION_TIMEOUT_MS);

  try {
    const rootBlocks = await listAllChildBlocks(notion, normalizedId);
    const markdown = await convertBlocksToMarkdown(notion, rootBlocks, 0);
    const contentHash = computeContentHash(markdown);
    const hasSubstantiveContent = hasSubstantiveContentBeyondTemplate(markdown);

    return {
      notionPageId: normalizedId,
      markdown,
      contentHash,
      hasSubstantiveContent,
    };
  } catch (err) {
    throw new Error(formatNotionError(err, 15));
  }
}

/**
 * Valida a assinatura HMAC-SHA256 (`X-Notion-Signature`) de webhooks do Notion
 * sobre o corpo bruto da requisição.
 */
export function verifyNotionWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;

  const trimmedHeader = signatureHeader.trim();
  const providedHex = trimmedHeader.startsWith("sha256=")
    ? trimmedHeader.slice("sha256=".length).trim().toLowerCase()
    : trimmedHeader.toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}
