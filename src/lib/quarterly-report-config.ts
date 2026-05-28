import {
  getDatabaseErrorLogContext,
  isDatabaseConnectionError,
} from "@/lib/db-errors";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const DEFAULT_FOUR_PS_AGENCIES = [
  "DOST Region VIII - Biliran",
  "DOST Region VIII - Leyte",
  "DOST Region VIII - Southern Leyte",
  "DOST Region VIII - Samar",
  "DOST Region VIII - Northern Samar",
  "DOST Region VIII - Eastern Samar",
] as const;

export const DEFAULT_FOUR_PS_PROGRAMS = [
  "CEST Program",
  "Grants-In-Aid and CEST Program",
  "Grants-In-Aid",
] as const;

const FOUR_PS_AGENCIES_KEY = "QUARTERLY_REPORT_FOUR_PS_AGENCIES";
const FOUR_PS_PROGRAMS_KEY = "QUARTERLY_REPORT_FOUR_PS_PROGRAMS";
const KPI_CARDS_KEY = "QUARTERLY_REPORT_KPI_CARDS";
const ELCAC_MONTHS_KEY = "QUARTERLY_REPORT_ELCAC_MONTHS";
const CUSTOM_REPORT_DEFINITIONS_KEY = "QUARTERLY_REPORT_CUSTOM_DEFINITIONS";
const CUSTOM_REPORT_ENTRIES_KEY = "QUARTERLY_REPORT_CUSTOM_ENTRIES";

export interface FourPsOptions {
  agencies: string[];
  programs: string[];
}

export type QuarterlyReportType = "cest" | "fourPs" | "epahp" | "elcac";

export interface QuarterlyKpiCardConfig {
  key: string;
  title: string;
  visible: boolean;
}

export type QuarterlyKpiCardConfigMap = Record<
  QuarterlyReportType,
  QuarterlyKpiCardConfig[]
>;

export interface ElcacReportOptions {
  lgeMonths: number[];
  prlecMonths: number[];
}

export type CustomReportFieldType = "text" | "number" | "textarea";

export interface CustomReportField {
  id: string;
  label: string;
  type: CustomReportFieldType;
}

export interface CustomReportKpiCard {
  id: string;
  title: string;
  type: "count" | "sum";
  fieldId?: string;
  visible: boolean;
}

export interface CustomReportDefinition {
  id: string;
  name: string;
  description: string;
  fields: CustomReportField[];
  kpiCards: CustomReportKpiCard[];
}

export interface CustomReportEntry {
  id: string;
  reportId: string;
  quarter: string;
  year: number;
  values: Record<string, string | number>;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_QUARTERLY_KPI_CARDS: QuarterlyKpiCardConfigMap = {
  cest: [
    { key: "sectionA", title: "Section A Total", visible: true },
    { key: "sectionB", title: "Section B Total", visible: true },
    { key: "kpiCategories", title: "KPI Categories", visible: true },
    { key: "pstos", title: "PSTOs", visible: true },
  ],
  fourPs: [
    { key: "entries", title: "Accomplishment Entries", visible: true },
    { key: "beneficiaries", title: "Total Beneficiaries", visible: true },
    { key: "engagements", title: "Regional Engagements", visible: true },
  ],
  epahp: [
    { key: "programs", title: "Programs", visible: true },
    { key: "cbos", title: "CBO Entries", visible: true },
    { key: "members", title: "Total Members", visible: true },
  ],
  elcac: [
    { key: "projects", title: "Projects", visible: true },
    { key: "lgeActivities", title: "LGE Activities", visible: true },
    { key: "lgeAttendees", title: "LGE Attendees", visible: true },
    { key: "prlecBeneficiaries", title: "PRLEC Beneficiaries", visible: true },
  ],
};

export const DEFAULT_ELCAC_REPORT_OPTIONS: ElcacReportOptions = {
  lgeMonths: [4, 5, 6, 7, 8, 9, 10, 11, 12],
  prlecMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

function normalizeOptionList(value: unknown, fallback: readonly string[]) {
  if (!Array.isArray(value)) return [...fallback];

  const seen = new Set<string>();
  const options: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const option = item.trim();
    if (!option) continue;
    const key = option.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(option);
  }

  return options.length > 0 ? options : [...fallback];
}

function normalizeMonths(value: unknown, fallback: number[]) {
  if (!Array.isArray(value)) return [...fallback];

  const months = Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item >= 1 && item <= 12),
    ),
  ).sort((a, b) => a - b);

  return months.length > 0 ? months : [...fallback];
}

function parseStoredJson(value: string | null | undefined) {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function normalizeFieldType(value: unknown): CustomReportFieldType {
  return value === "number" || value === "textarea" ? value : "text";
}

function normalizeCustomReportField(
  value: unknown,
  index: number,
): CustomReportField | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const label = typeof source.label === "string" ? source.label.trim() : "";
  if (!label) return null;
  const idSource = typeof source.id === "string" ? source.id : label;
  const id = slugify(idSource) || `field-${index + 1}`;

  return {
    id,
    label,
    type: normalizeFieldType(source.type),
  };
}

function normalizeCustomReportKpiCard(
  value: unknown,
  index: number,
  fields: CustomReportField[],
): CustomReportKpiCard | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const title = typeof source.title === "string" ? source.title.trim() : "";
  if (!title) return null;
  const type = source.type === "sum" ? "sum" : "count";
  const fieldId =
    typeof source.fieldId === "string" ? source.fieldId : undefined;
  const validFieldId =
    type === "sum" &&
    fields.some((field) => field.id === fieldId && field.type === "number")
      ? fieldId
      : undefined;

  return {
    id:
      typeof source.id === "string" && source.id.trim()
        ? slugify(source.id) || `card-${index + 1}`
        : `card-${index + 1}`,
    title,
    type,
    fieldId: validFieldId,
    visible: typeof source.visible === "boolean" ? source.visible : true,
  };
}

export function normalizeCustomReportDefinitions(
  value: unknown,
): CustomReportDefinition[] {
  if (!Array.isArray(value)) return [];

  const usedReportIds = new Set<string>();
  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const source = item as Record<string, unknown>;
      const name = typeof source.name === "string" ? source.name.trim() : "";
      if (!name) return null;

      const baseId =
        slugify(typeof source.id === "string" ? source.id : name) ||
        `custom-report-${index + 1}`;
      let id = baseId;
      let suffix = 2;
      while (usedReportIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedReportIds.add(id);

      const fields = Array.isArray(source.fields)
        ? source.fields
            .map((field, fieldIndex) =>
              normalizeCustomReportField(field, fieldIndex),
            )
            .filter((field): field is CustomReportField => Boolean(field))
        : [];

      const uniqueFields = fields.filter(
        (field, fieldIndex) =>
          fields.findIndex((candidate) => candidate.id === field.id) ===
          fieldIndex,
      );

      if (uniqueFields.length === 0) {
        uniqueFields.push({ id: "title", label: "Title", type: "text" });
      }

      const kpiCards = Array.isArray(source.kpiCards)
        ? source.kpiCards
            .map((card, cardIndex) =>
              normalizeCustomReportKpiCard(card, cardIndex, uniqueFields),
            )
            .filter((card): card is CustomReportKpiCard => Boolean(card))
        : [];

      if (kpiCards.length === 0) {
        kpiCards.push({
          id: "entries",
          title: "Entries",
          type: "count",
          visible: true,
        });
      }

      return {
        id,
        name,
        description:
          typeof source.description === "string"
            ? source.description.trim()
            : "",
        fields: uniqueFields,
        kpiCards,
      };
    })
    .filter((report): report is CustomReportDefinition => Boolean(report));
}

export function normalizeCustomReportEntries(
  value: unknown,
): CustomReportEntry[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const source = item as Record<string, unknown>;
      const id = typeof source.id === "string" ? source.id : "";
      const reportId =
        typeof source.reportId === "string" ? source.reportId : "";
      const quarter = typeof source.quarter === "string" ? source.quarter : "";
      const year = Number(source.year);
      const values =
        source.values && typeof source.values === "object"
          ? (source.values as Record<string, string | number>)
          : {};

      if (!id || !reportId || !quarter || !Number.isInteger(year)) return null;

      return {
        id,
        reportId,
        quarter,
        year,
        values,
        createdAt:
          typeof source.createdAt === "string"
            ? source.createdAt
            : new Date().toISOString(),
        updatedAt:
          typeof source.updatedAt === "string"
            ? source.updatedAt
            : new Date().toISOString(),
      };
    })
    .filter((entry): entry is CustomReportEntry => Boolean(entry));
}

function parseStoredOptions(
  value: string | null | undefined,
  fallback: readonly string[],
) {
  if (!value) return [...fallback];

  try {
    return normalizeOptionList(JSON.parse(value), fallback);
  } catch {
    return [...fallback];
  }
}

async function readConfigWithFallback<T>(
  label: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isDatabaseConnectionError(error)) throw error;

    logger.warn(
      `Quarterly report ${label} unavailable; using defaults`,
      getDatabaseErrorLogContext(error),
    );
    return fallback;
  }
}

export function normalizeFourPsOptions(value: unknown): FourPsOptions {
  const source =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  return {
    agencies: normalizeOptionList(source.agencies, DEFAULT_FOUR_PS_AGENCIES),
    programs: normalizeOptionList(source.programs, DEFAULT_FOUR_PS_PROGRAMS),
  };
}

export function normalizeQuarterlyKpiCards(
  value: unknown,
): QuarterlyKpiCardConfigMap {
  const source =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const normalized = {} as QuarterlyKpiCardConfigMap;

  for (const reportType of Object.keys(
    DEFAULT_QUARTERLY_KPI_CARDS,
  ) as QuarterlyReportType[]) {
    const incoming = Array.isArray(source[reportType])
      ? (source[reportType] as unknown[])
      : [];
    const incomingMap = new Map(
      incoming
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object",
        )
        .map((item) => [String(item.key || ""), item]),
    );

    normalized[reportType] = DEFAULT_QUARTERLY_KPI_CARDS[reportType].map(
      (card) => {
        const override = incomingMap.get(card.key);
        const title =
          typeof override?.title === "string" && override.title.trim()
            ? override.title.trim()
            : card.title;

        return {
          key: card.key,
          title,
          visible:
            typeof override?.visible === "boolean"
              ? override.visible
              : card.visible,
        };
      },
    );
  }

  return normalized;
}

export function normalizeElcacReportOptions(
  value: unknown,
): ElcacReportOptions {
  const source =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    lgeMonths: normalizeMonths(
      source.lgeMonths,
      DEFAULT_ELCAC_REPORT_OPTIONS.lgeMonths,
    ),
    prlecMonths: normalizeMonths(
      source.prlecMonths,
      DEFAULT_ELCAC_REPORT_OPTIONS.prlecMonths,
    ),
  };
}

export async function getFourPsOptions(): Promise<FourPsOptions> {
  return readConfigWithFallback(
    "4Ps options",
    async () => {
      const rows = await prisma.systemSetting.findMany({
        where: {
          key: {
            in: [FOUR_PS_AGENCIES_KEY, FOUR_PS_PROGRAMS_KEY],
          },
        },
        select: {
          key: true,
          value: true,
        },
      });

      const map = new Map(rows.map((row) => [row.key, row.value]));

      return {
        agencies: parseStoredOptions(
          map.get(FOUR_PS_AGENCIES_KEY),
          DEFAULT_FOUR_PS_AGENCIES,
        ),
        programs: parseStoredOptions(
          map.get(FOUR_PS_PROGRAMS_KEY),
          DEFAULT_FOUR_PS_PROGRAMS,
        ),
      };
    },
    {
      agencies: [...DEFAULT_FOUR_PS_AGENCIES],
      programs: [...DEFAULT_FOUR_PS_PROGRAMS],
    },
  );
}

export async function getQuarterlyKpiCards(): Promise<QuarterlyKpiCardConfigMap> {
  return readConfigWithFallback(
    "KPI card settings",
    async () => {
      const row = await prisma.systemSetting.findUnique({
        where: { key: KPI_CARDS_KEY },
        select: { value: true },
      });

      return normalizeQuarterlyKpiCards(parseStoredJson(row?.value));
    },
    normalizeQuarterlyKpiCards(undefined),
  );
}

export async function getElcacReportOptions(): Promise<ElcacReportOptions> {
  return readConfigWithFallback(
    "ELCAC options",
    async () => {
      const row = await prisma.systemSetting.findUnique({
        where: { key: ELCAC_MONTHS_KEY },
        select: { value: true },
      });

      return normalizeElcacReportOptions(parseStoredJson(row?.value));
    },
    normalizeElcacReportOptions(undefined),
  );
}

export async function getCustomReportDefinitions(): Promise<
  CustomReportDefinition[]
> {
  return readConfigWithFallback(
    "custom report definitions",
    async () => {
      const row = await prisma.systemSetting.findUnique({
        where: { key: CUSTOM_REPORT_DEFINITIONS_KEY },
        select: { value: true },
      });

      return normalizeCustomReportDefinitions(parseStoredJson(row?.value));
    },
    [],
  );
}

export async function getCustomReportEntries(): Promise<CustomReportEntry[]> {
  return readConfigWithFallback(
    "custom report entries",
    async () => {
      const row = await prisma.systemSetting.findUnique({
        where: { key: CUSTOM_REPORT_ENTRIES_KEY },
        select: { value: true },
      });

      return normalizeCustomReportEntries(parseStoredJson(row?.value));
    },
    [],
  );
}

export async function saveFourPsOptions(
  options: FourPsOptions,
  updatedBy?: string | null,
) {
  await prisma.$transaction([
    prisma.systemSetting.upsert({
      where: { key: FOUR_PS_AGENCIES_KEY },
      update: {
        value: JSON.stringify(options.agencies),
        isSecret: false,
        updatedBy: updatedBy ?? null,
      },
      create: {
        key: FOUR_PS_AGENCIES_KEY,
        value: JSON.stringify(options.agencies),
        isSecret: false,
        updatedBy: updatedBy ?? null,
      },
    }),
    prisma.systemSetting.upsert({
      where: { key: FOUR_PS_PROGRAMS_KEY },
      update: {
        value: JSON.stringify(options.programs),
        isSecret: false,
        updatedBy: updatedBy ?? null,
      },
      create: {
        key: FOUR_PS_PROGRAMS_KEY,
        value: JSON.stringify(options.programs),
        isSecret: false,
        updatedBy: updatedBy ?? null,
      },
    }),
  ]);

  return options;
}

export async function saveQuarterlyKpiCards(
  cards: QuarterlyKpiCardConfigMap,
  updatedBy?: string | null,
) {
  await prisma.systemSetting.upsert({
    where: { key: KPI_CARDS_KEY },
    update: {
      value: JSON.stringify(cards),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
    create: {
      key: KPI_CARDS_KEY,
      value: JSON.stringify(cards),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
  });

  return cards;
}

export async function saveElcacReportOptions(
  options: ElcacReportOptions,
  updatedBy?: string | null,
) {
  await prisma.systemSetting.upsert({
    where: { key: ELCAC_MONTHS_KEY },
    update: {
      value: JSON.stringify(options),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
    create: {
      key: ELCAC_MONTHS_KEY,
      value: JSON.stringify(options),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
  });

  return options;
}

export async function saveCustomReportDefinitions(
  definitions: CustomReportDefinition[],
  updatedBy?: string | null,
) {
  await prisma.systemSetting.upsert({
    where: { key: CUSTOM_REPORT_DEFINITIONS_KEY },
    update: {
      value: JSON.stringify(definitions),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
    create: {
      key: CUSTOM_REPORT_DEFINITIONS_KEY,
      value: JSON.stringify(definitions),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
  });

  return definitions;
}

export async function saveCustomReportEntries(
  entries: CustomReportEntry[],
  updatedBy?: string | null,
) {
  await prisma.systemSetting.upsert({
    where: { key: CUSTOM_REPORT_ENTRIES_KEY },
    update: {
      value: JSON.stringify(entries),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
    create: {
      key: CUSTOM_REPORT_ENTRIES_KEY,
      value: JSON.stringify(entries),
      isSecret: false,
      updatedBy: updatedBy ?? null,
    },
  });

  return entries;
}
