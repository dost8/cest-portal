import ExcelJS from "exceljs";

export type SpreadsheetRow = Record<string, string>;

function normalizeHeader(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function stringifyCell(value: ExcelJS.CellValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stringifyCell(item as ExcelJS.CellValue))
      .join(" ")
      .trim();
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string")
      return value.text.trim();
    if ("hyperlink" in value && typeof value.hyperlink === "string")
      return value.hyperlink.trim();
    if ("result" in value && value.result !== undefined)
      return stringifyCell(value.result as ExcelJS.CellValue);
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((item) => item.text)
        .join("")
        .trim();
    }
  }
  return String(value).trim();
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentCell);
      currentCell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow.map((cell) => cell.trim()));
      }
      currentRow = [];
      currentCell = "";
      continue;
    }

    currentCell += char;
  }

  currentRow.push(currentCell);
  if (currentRow.some((cell) => cell.trim() !== "")) {
    rows.push(currentRow.map((cell) => cell.trim()));
  }

  return rows;
}

function mapRows(rawRows: string[][]): SpreadsheetRow[] {
  if (rawRows.length === 0) return [];

  const headerRow = rawRows[0].map((header, index) =>
    normalizeHeader(header || `column${index + 1}`),
  );
  const seenHeaders = new Map<string, number>();
  const headers = headerRow.map((header) => {
    const count = seenHeaders.get(header) || 0;
    seenHeaders.set(header, count + 1);
    return count === 0 ? header : `${header}${count + 1}`;
  });

  return rawRows.slice(1).flatMap((row) => {
    const mapped = headers.reduce<SpreadsheetRow>((acc, header, index) => {
      acc[header] = (row[index] || "").trim();
      return acc;
    }, {});

    const hasValues = Object.values(mapped).some((value) => value !== "");
    return hasValues ? [mapped] : [];
  });
}

export async function readSpreadsheetRows(
  file: File,
): Promise<SpreadsheetRow[]> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".csv")) {
    return mapRows(parseCsv(await file.text()));
  }

  if (!lowerName.endsWith(".xlsx")) {
    throw new Error("Only CSV and Excel (.xlsx) files are supported.");
  }

  const workbook = new ExcelJS.Workbook();
  const buffer = Buffer.from(await file.arrayBuffer());
  await workbook.xlsx.load(buffer as any);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const rawRows: string[][] = [];
  worksheet.eachRow((row) => {
    const values = row.values;
    const rowValues = Array.isArray(values)
      ? values
          .slice(1)
          .map((value) => stringifyCell(value as ExcelJS.CellValue))
      : [];
    rawRows.push(rowValues);
  });

  return mapRows(rawRows);
}

export function getImportValue(row: SpreadsheetRow, aliases: string[]) {
  for (const alias of aliases) {
    const normalizedAlias = normalizeHeader(alias);
    if (normalizedAlias in row) {
      return row[normalizedAlias];
    }
  }
  return "";
}

export function parseImportString(row: SpreadsheetRow, aliases: string[]) {
  const value = getImportValue(row, aliases).trim();
  return value || null;
}

export function parseImportRequiredString(
  row: SpreadsheetRow,
  aliases: string[],
) {
  return getImportValue(row, aliases).trim();
}

export function parseImportNumber(row: SpreadsheetRow, aliases: string[]) {
  const value = getImportValue(row, aliases).trim();
  if (!value) return null;
  const normalized = value.replace(/,/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseImportDate(row: SpreadsheetRow, aliases: string[]) {
  const value = getImportValue(row, aliases).trim();
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function parseImportBoolean(
  row: SpreadsheetRow,
  aliases: string[],
  fallback = false,
) {
  const value = getImportValue(row, aliases).trim().toLowerCase();
  if (!value) return fallback;
  return ["true", "1", "yes", "y", "x", "checked"].includes(value);
}

export function parseImportStringList(row: SpreadsheetRow, aliases: string[]) {
  const value = getImportValue(row, aliases).trim();
  if (!value) return [];
  return value
    .split(/[;,|]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseImportJson<T>(value: string, fallback: T) {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}
