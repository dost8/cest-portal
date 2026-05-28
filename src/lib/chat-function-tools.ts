import {
  FunctionCallingMode,
  SchemaType,
  type FunctionCall,
  type Part,
  type Tool,
} from "@google/generative-ai";
import { prisma } from "@/lib/prisma";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import type { User } from "@/lib/types";

type ToolResult = {
  name: string;
  data: Record<string, unknown>;
};

type ToolExecutionResult = {
  parts: Part[];
  markdown: string;
};

type ToolExecutor = (
  args: Record<string, unknown>,
  viewer?: User,
) => Promise<ToolResult>;

const PROVINCE_ENUM = [
  "Biliran",
  "Leyte",
  "Southern Leyte",
  "Eastern Samar",
  "Northern Samar",
  "Samar",
] as const;

const RANKING_METRICS = [
  "dost_funding",
  "total_funding",
  "beneficiaries",
  "liquidated_amount",
  "recent_deadline",
  "overdue_priority",
] as const;

const RESTRICTED_VALUE = "__RESTRICTED__";

function normalizeLimit(value: unknown, fallback: number, max = 10): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(1, Math.min(max, Math.floor(value)));
}

function normalizeProvince(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeYear(value: unknown): number | undefined {
  if (typeof value !== "number" || Number.isNaN(value)) return undefined;
  const year = Math.floor(value);
  return year >= 2000 && year <= 2100 ? year : undefined;
}

function canViewFunding(viewer?: User) {
  return Boolean(
    viewer &&
      (hasPermission(viewer, Permissions.PROJECT_FUNDING_VIEW) ||
        hasPermission(viewer, Permissions.BUDGET_VIEW) ||
        hasPermission(viewer, Permissions.FUND_UTIL_VIEW)),
  );
}

function canViewBeneficiaries(viewer?: User) {
  return Boolean(
    viewer && hasPermission(viewer, Permissions.PROJECT_BENEFICIARIES_VIEW),
  );
}

function canViewLiquidation(viewer?: User) {
  return Boolean(
    viewer && hasPermission(viewer, Permissions.PROJECT_LIQUIDATION_VIEW),
  );
}

function restrictedValue(canView: boolean, value: unknown) {
  return canView ? value : RESTRICTED_VALUE;
}

function isRestrictedValue(value: unknown): boolean {
  return value === RESTRICTED_VALUE;
}

function deniedToolResult(name: string, area: string): ToolResult {
  return {
    name,
    data: {
      error: `I cannot provide ${area} because your account does not have the required permission.`,
    },
  };
}

function hasFilterValues(filter: Record<string, unknown>) {
  return Object.keys(filter).length > 0;
}

function buildProjectWhere(
  viewer?: User,
  filters: Record<string, unknown> = {},
) {
  const clauses: Record<string, unknown>[] = [{ deleted: false }];
  if (!viewer) {
    clauses.push({ id: "__no_authenticated_viewer__" });
  }
  const visibility = viewer ? getProjectVisibilityFilter(viewer) : {};

  if (hasFilterValues(visibility)) clauses.push(visibility);
  if (hasFilterValues(filters)) clauses.push(filters);

  return clauses.length === 1 ? clauses[0] : { AND: clauses };
}

function formatCurrency(value: unknown): string {
  if (isRestrictedValue(value)) return "Restricted";

  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(typeof value === "number" ? value : 0);
}

function formatDate(value: unknown): string {
  if (isRestrictedValue(value)) return "Restricted";
  if (typeof value !== "string" || !value) return "N/A";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "N/A"
    : date.toLocaleDateString("en-PH");
}

function toCell(value: unknown, fallback = "N/A"): string | number {
  if (isRestrictedValue(value)) return "Restricted";
  if (typeof value === "string" || typeof value === "number") return value;
  return fallback;
}

function formatInteger(value: unknown): string {
  if (isRestrictedValue(value)) return "Restricted";
  if (typeof value === "number" && Number.isFinite(value))
    return value.toLocaleString("en-PH");
  return "0";
}

function toMarkdownTable(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const header = `| ${headers.join(" | ")} |`;
  const divider = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows
    .map((row) => `| ${row.map((cell) => String(cell)).join(" | ")} |`)
    .join("\n");
  return [header, divider, body].filter(Boolean).join("\n");
}

function formatToolResultMarkdown(result: ToolResult): string {
  if (typeof result.data.error === "string") {
    return result.data.error;
  }

  switch (result.name) {
    case "get_project_details": {
      const projects = Array.isArray(result.data.projects)
        ? (result.data.projects as Array<Record<string, unknown>>)
        : [];
      if (projects.length === 0) {
        return `### Project Lookup\nNo matching project records were found.`;
      }
      return [
        `### Project Lookup`,
        `Found **${result.data.count ?? projects.length}** matching project record(s).`,
        toMarkdownTable(
          [
            "Code",
            "Title",
            "Province",
            "Year",
            "Status",
            "Funding",
            "Beneficiaries",
          ],
          projects.map((project) => [
            toCell(project.cestCode),
            toCell(project.title),
            toCell(project.province),
            toCell(project.year),
            toCell(project.status),
            formatCurrency(project.dostFunding),
            formatInteger(project.beneficiaries),
          ]),
        ),
      ].join("\n\n");
    }
    case "get_overdue_projects": {
      const projects = Array.isArray(result.data.projects)
        ? (result.data.projects as Array<Record<string, unknown>>)
        : [];
      return [
        `### Overdue Projects`,
        `Found **${result.data.count ?? projects.length}** overdue or for-liquidation project(s)${result.data.province ? ` in **${result.data.province}**` : ""}.`,
        projects.length > 0
          ? toMarkdownTable(
              ["Code", "Title", "Province", "Due Date", "Status", "Funding"],
              projects.map((project) => [
                toCell(project.cestCode),
                toCell(project.title),
                toCell(project.province),
                formatDate(project.liquidationDueDate),
                toCell(project.liquidationStatus),
                formatCurrency(project.dostFunding),
              ]),
            )
          : "No overdue projects were returned.",
      ].join("\n\n");
    }
    case "compare_provinces": {
      const rows = Array.isArray(result.data.comparison)
        ? (result.data.comparison as Array<Record<string, unknown>>)
        : [];
      return [
        `### Province Comparison`,
        `Compared **${rows.length}** province record(s)${result.data.year ? ` for **${result.data.year}**` : ""}.`,
        rows.length > 0
          ? toMarkdownTable(
              [
                "Province",
                "Projects",
                "DOST Funding",
                "Total Funding",
                "Liquidated",
                "Beneficiaries",
              ],
              rows.map((row) => [
                toCell(row.province),
                toCell(row.projects, "0"),
                formatCurrency(row.dostFunding),
                formatCurrency(row.totalFunding),
                formatCurrency(row.amountLiquidated),
                formatInteger(row.beneficiaries),
              ]),
            )
          : "No province comparison data was returned.",
      ].join("\n\n");
    }
    case "get_top_projects": {
      const projects = Array.isArray(result.data.projects)
        ? (result.data.projects as Array<Record<string, unknown>>)
        : [];
      const metric =
        typeof result.data.metric === "string"
          ? result.data.metric.replaceAll("_", " ")
          : "ranking";
      return [
        `### Top Projects`,
        `Showing **${projects.length}** ranked project(s) by **${metric}**${result.data.province ? ` in **${result.data.province}**` : ""}${result.data.year ? ` for **${result.data.year}**` : ""}.`,
        projects.length > 0
          ? toMarkdownTable(
              [
                "Rank",
                "Code",
                "Title",
                "Province",
                "Year",
                "Funding",
                "Beneficiaries",
                "Due Date",
              ],
              projects.map((project) => [
                toCell(project.rank, "-"),
                toCell(project.cestCode),
                toCell(project.title),
                toCell(project.province),
                toCell(project.year),
                formatCurrency(project.dostFunding),
                formatInteger(project.beneficiaries),
                formatDate(project.liquidationDueDate),
              ]),
            )
          : "No ranked project data was returned.",
      ].join("\n\n");
    }
    case "compare_years": {
      const rows = Array.isArray(result.data.comparison)
        ? (result.data.comparison as Array<Record<string, unknown>>)
        : [];
      return [
        `### Year Comparison`,
        `Compared **${rows.length}** year record(s)${result.data.province ? ` for **${result.data.province}**` : ""}.`,
        rows.length > 0
          ? toMarkdownTable(
              [
                "Year",
                "Projects",
                "DOST Funding",
                "Total Funding",
                "Liquidated",
                "Beneficiaries",
              ],
              rows.map((row) => [
                toCell(row.year),
                toCell(row.projects, "0"),
                formatCurrency(row.dostFunding),
                formatCurrency(row.totalFunding),
                formatCurrency(row.amountLiquidated),
                formatInteger(row.beneficiaries),
              ]),
            )
          : "No year comparison data was returned.",
      ].join("\n\n");
    }
    case "get_priority_projects": {
      const projects = Array.isArray(result.data.priorities)
        ? (result.data.priorities as Array<Record<string, unknown>>)
        : [];
      return [
        `### Priority Projects`,
        `Showing **${projects.length}** monitoring priority project(s)${result.data.province ? ` in **${result.data.province}**` : ""}.`,
        projects.length > 0
          ? toMarkdownTable(
              [
                "Code",
                "Title",
                "Province",
                "Year",
                "Status",
                "Liquidation",
                "Due Date",
              ],
              projects.map((project) => [
                toCell(project.cestCode),
                toCell(project.title),
                toCell(project.province),
                toCell(project.year),
                toCell(project.status),
                toCell(project.liquidationStatus),
                formatDate(project.liquidationDueDate),
              ]),
            )
          : "No priority project data was returned.",
      ].join("\n\n");
    }
    case "summarize_portal_metrics": {
      return [
        `### Portal Metrics`,
        `Summary${result.data.province ? ` for **${result.data.province}**` : ""}${result.data.year ? ` in **${result.data.year}**` : ""}:`,
        `- Total Projects: **${result.data.totalProjects ?? 0}**`,
        `- DOST Funding: **${formatCurrency(result.data.dostFunding)}**`,
        `- Total Funding: **${formatCurrency(result.data.totalFunding)}**`,
        `- Amount Disbursed: **${formatCurrency(result.data.amountDisbursed)}**`,
        `- Amount Liquidated: **${formatCurrency(result.data.amountLiquidated)}**`,
        `- Beneficiaries: **${formatInteger(result.data.beneficiaries)}**`,
      ].join("\n");
    }
    default:
      return `### Tool Result\nStructured data was returned for **${result.name}**.`;
  }
}

async function getProjectDetails(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  const limit = normalizeLimit(args.limit, 5, 8);
  const allowFunding = canViewFunding(viewer);
  const allowLiquidation = canViewLiquidation(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);

  if (!query) {
    return {
      name: "get_project_details",
      data: { error: "A project search term is required." },
    };
  }

  const projects = await prisma.project.findMany({
    where: buildProjectWhere(viewer, {
      OR: [
        { cestCode: { contains: query } },
        { title: { contains: query } },
        { implementingAgency: { contains: query } },
        { province: { contains: query } },
        { municipality: { contains: query } },
      ],
    }),
    take: limit,
    orderBy: [{ year: "desc" }, { title: "asc" }],
    select: {
      cestCode: true,
      title: true,
      province: true,
      municipality: true,
      year: true,
      status: true,
      liquidationStatus: true,
      implementingAgency: true,
      dostFunding: true,
      totalFunding: true,
      amountLiquidated: true,
      liquidationDueDate: true,
      noOfIndividualBeneficiaries: true,
    },
  });

  return {
    name: "get_project_details",
    data: {
      query,
      count: projects.length,
      projects: projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        municipality: project.municipality,
        year: project.year,
        status: project.status,
        liquidationStatus: restrictedValue(
          allowLiquidation,
          project.liquidationStatus,
        ),
        implementingAgency: project.implementingAgency,
        dostFunding: restrictedValue(allowFunding, project.dostFunding ?? 0),
        totalFunding: restrictedValue(allowFunding, project.totalFunding ?? 0),
        amountLiquidated: restrictedValue(
          allowLiquidation,
          project.amountLiquidated ?? 0,
        ),
        liquidationDueDate: restrictedValue(
          allowLiquidation,
          project.liquidationDueDate?.toISOString() ?? null,
        ),
        beneficiaries: restrictedValue(
          allowBeneficiaries,
          project.noOfIndividualBeneficiaries ?? 0,
        ),
      })),
    },
  };
}

async function getOverdueProjects(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  if (!canViewLiquidation(viewer)) {
    return deniedToolResult(
      "get_overdue_projects",
      "liquidation deadline details",
    );
  }

  const province = normalizeProvince(args.province);
  const limit = normalizeLimit(args.limit, 5, 10);
  const allowFunding = canViewFunding(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);

  const projects = await prisma.project.findMany({
    where: {
      AND: [
        buildProjectWhere(viewer, province ? { province } : {}),
        {
          liquidationStatus: { in: ["FOR_LIQUIDATION", "OVERDUE"] },
          liquidationDueDate: { lt: new Date() },
        },
      ],
    },
    take: limit,
    orderBy: [{ liquidationDueDate: "asc" }],
    select: {
      cestCode: true,
      title: true,
      province: true,
      year: true,
      liquidationStatus: true,
      liquidationDueDate: true,
      dostFunding: true,
      implementingAgency: true,
      noOfIndividualBeneficiaries: true,
    },
  });

  return {
    name: "get_overdue_projects",
    data: {
      province: province ?? null,
      count: projects.length,
      projects: projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        year: project.year,
        liquidationStatus: project.liquidationStatus,
        liquidationDueDate: project.liquidationDueDate?.toISOString() ?? null,
        dostFunding: restrictedValue(allowFunding, project.dostFunding ?? 0),
        implementingAgency: project.implementingAgency,
        beneficiaries: restrictedValue(
          allowBeneficiaries,
          project.noOfIndividualBeneficiaries ?? 0,
        ),
      })),
    },
  };
}

async function compareProvinces(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  const rawProvinces = Array.isArray(args.provinces) ? args.provinces : [];
  const provinces = rawProvinces
    .filter(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    )
    .map((value) => value.trim())
    .slice(0, 4);
  const year = normalizeYear(args.year);
  const allowFunding = canViewFunding(viewer);
  const allowLiquidation = canViewLiquidation(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);

  const where = buildProjectWhere(viewer, {
    ...(provinces.length > 0 ? { province: { in: provinces } } : {}),
    ...(year ? { year } : {}),
  });

  const grouped = await prisma.project.groupBy({
    by: ["province"],
    where,
    _count: true,
    _sum: {
      dostFunding: true,
      totalFunding: true,
      amountLiquidated: true,
      noOfIndividualBeneficiaries: true,
    },
  });

  const rows = grouped.map((row) => ({
    province: row.province,
    projects: row._count,
    dostFunding: restrictedValue(allowFunding, row._sum.dostFunding ?? 0),
    totalFunding: restrictedValue(allowFunding, row._sum.totalFunding ?? 0),
    amountLiquidated: restrictedValue(
      allowLiquidation,
      row._sum.amountLiquidated ?? 0,
    ),
    beneficiaries: restrictedValue(
      allowBeneficiaries,
      row._sum.noOfIndividualBeneficiaries ?? 0,
    ),
  }));

  return {
    name: "compare_provinces",
    data: {
      provinces: provinces.length > 0 ? provinces : null,
      year: year ?? null,
      count: rows.length,
      comparison: rows,
    },
  };
}

async function getTopProjects(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  const province = normalizeProvince(args.province);
  const year = normalizeYear(args.year);
  const limit = normalizeLimit(args.limit, 5, 10);
  const metric =
    typeof args.metric === "string" &&
    (RANKING_METRICS as readonly string[]).includes(args.metric)
      ? args.metric
      : "dost_funding";
  const allowFunding = canViewFunding(viewer);
  const allowLiquidation = canViewLiquidation(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);

  if (
    (metric === "dost_funding" || metric === "total_funding") &&
    !allowFunding
  ) {
    return deniedToolResult("get_top_projects", "funding rankings");
  }
  if (metric === "beneficiaries" && !allowBeneficiaries) {
    return deniedToolResult("get_top_projects", "beneficiary rankings");
  }
  if (
    (metric === "liquidated_amount" || metric === "recent_deadline") &&
    !allowLiquidation
  ) {
    return deniedToolResult("get_top_projects", "liquidation rankings");
  }
  if (metric === "overdue_priority" && (!allowLiquidation || !allowFunding)) {
    return deniedToolResult("get_top_projects", "overdue priority rankings");
  }

  const where = buildProjectWhere(viewer, {
    ...(province ? { province } : {}),
    ...(year ? { year } : {}),
  });

  const orderBy =
    metric === "beneficiaries"
      ? [
          { noOfIndividualBeneficiaries: "desc" as const },
          { year: "desc" as const },
        ]
      : metric === "total_funding"
        ? [{ totalFunding: "desc" as const }, { year: "desc" as const }]
        : metric === "liquidated_amount"
          ? [{ amountLiquidated: "desc" as const }, { year: "desc" as const }]
          : metric === "recent_deadline"
            ? [
                { liquidationDueDate: "asc" as const },
                { year: "desc" as const },
              ]
            : metric === "overdue_priority"
              ? [
                  { liquidationDueDate: "asc" as const },
                  { dostFunding: "desc" as const },
                ]
              : [{ dostFunding: "desc" as const }, { year: "desc" as const }];

  const projects = await prisma.project.findMany({
    where: {
      AND: [
        where,
        ...(metric === "overdue_priority"
          ? [
              {
                liquidationStatus: { in: ["FOR_LIQUIDATION", "OVERDUE"] },
                liquidationDueDate: { lt: new Date() },
              },
            ]
          : metric === "recent_deadline"
            ? [
                {
                  liquidationStatus: { not: "LIQUIDATED" },
                  liquidationDueDate: { not: null },
                },
              ]
            : []),
      ],
    },
    take: limit,
    orderBy,
    select: {
      cestCode: true,
      title: true,
      province: true,
      year: true,
      status: true,
      liquidationStatus: true,
      liquidationDueDate: true,
      dostFunding: true,
      totalFunding: true,
      amountLiquidated: true,
      noOfIndividualBeneficiaries: true,
      implementingAgency: true,
    },
  });

  return {
    name: "get_top_projects",
    data: {
      metric,
      province: province ?? null,
      year: year ?? null,
      count: projects.length,
      projects: projects.map((project, index) => ({
        rank: index + 1,
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        year: project.year,
        status: project.status,
        liquidationStatus: restrictedValue(
          allowLiquidation,
          project.liquidationStatus,
        ),
        liquidationDueDate: restrictedValue(
          allowLiquidation,
          project.liquidationDueDate?.toISOString() ?? null,
        ),
        dostFunding: restrictedValue(allowFunding, project.dostFunding ?? 0),
        totalFunding: restrictedValue(allowFunding, project.totalFunding ?? 0),
        amountLiquidated: restrictedValue(
          allowLiquidation,
          project.amountLiquidated ?? 0,
        ),
        beneficiaries: restrictedValue(
          allowBeneficiaries,
          project.noOfIndividualBeneficiaries ?? 0,
        ),
        implementingAgency: project.implementingAgency,
      })),
    },
  };
}

async function compareYears(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  const province = normalizeProvince(args.province);
  const rawYears = Array.isArray(args.years) ? args.years : [];
  const allowFunding = canViewFunding(viewer);
  const allowLiquidation = canViewLiquidation(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);
  const years = rawYears
    .filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value),
    )
    .map((value) => Math.floor(value))
    .filter((value) => value >= 2000 && value <= 2100)
    .slice(0, 4);

  const grouped = await prisma.project.groupBy({
    by: ["year"],
    where: buildProjectWhere(viewer, {
      ...(province ? { province } : {}),
      ...(years.length > 0 ? { year: { in: years } } : {}),
    }),
    _count: true,
    _sum: {
      dostFunding: true,
      totalFunding: true,
      amountLiquidated: true,
      noOfIndividualBeneficiaries: true,
    },
    orderBy: { year: "asc" },
  });

  return {
    name: "compare_years",
    data: {
      province: province ?? null,
      years: years.length > 0 ? years : null,
      count: grouped.length,
      comparison: grouped.map((row) => ({
        year: row.year,
        projects: row._count,
        dostFunding: restrictedValue(allowFunding, row._sum.dostFunding ?? 0),
        totalFunding: restrictedValue(allowFunding, row._sum.totalFunding ?? 0),
        amountLiquidated: restrictedValue(
          allowLiquidation,
          row._sum.amountLiquidated ?? 0,
        ),
        beneficiaries: restrictedValue(
          allowBeneficiaries,
          row._sum.noOfIndividualBeneficiaries ?? 0,
        ),
      })),
    },
  };
}

async function getPriorityProjects(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  if (!canViewLiquidation(viewer)) {
    return deniedToolResult(
      "get_priority_projects",
      "liquidation priority details",
    );
  }

  const province = normalizeProvince(args.province);
  const limit = normalizeLimit(args.limit, 5, 10);
  const allowFunding = canViewFunding(viewer);

  const projects = await prisma.project.findMany({
    where: {
      AND: [
        buildProjectWhere(viewer, province ? { province } : {}),
        {
          OR: [
            { liquidationStatus: "OVERDUE" },
            { liquidationStatus: "FOR_LIQUIDATION" },
            { status: "ONGOING" },
          ],
        },
      ],
    },
    take: limit,
    orderBy: [{ liquidationDueDate: "asc" }, { year: "desc" }],
    select: {
      cestCode: true,
      title: true,
      province: true,
      year: true,
      status: true,
      liquidationStatus: true,
      liquidationDueDate: true,
      dostFunding: true,
      amountLiquidated: true,
    },
  });

  return {
    name: "get_priority_projects",
    data: {
      province: province ?? null,
      count: projects.length,
      priorities: projects.map((project) => ({
        cestCode: project.cestCode,
        title: project.title,
        province: project.province,
        year: project.year,
        status: project.status,
        liquidationStatus: project.liquidationStatus,
        liquidationDueDate: project.liquidationDueDate?.toISOString() ?? null,
        dostFunding: restrictedValue(allowFunding, project.dostFunding ?? 0),
        amountLiquidated: project.amountLiquidated ?? 0,
      })),
    },
  };
}

async function summarizeMetrics(
  args: Record<string, unknown>,
  viewer?: User,
): Promise<ToolResult> {
  const province = normalizeProvince(args.province);
  const year = normalizeYear(args.year);
  const allowFunding = canViewFunding(viewer);
  const allowLiquidation = canViewLiquidation(viewer);
  const allowBeneficiaries = canViewBeneficiaries(viewer);

  const where = buildProjectWhere(viewer, {
    ...(province ? { province } : {}),
    ...(year ? { year } : {}),
  });

  const [stats, statuses, liquidation] = await Promise.all([
    prisma.project.aggregate({
      where,
      _count: true,
      _sum: {
        dostFunding: true,
        totalFunding: true,
        amountDisbursed: true,
        amountLiquidated: true,
        noOfIndividualBeneficiaries: true,
      },
    }),
    prisma.project.groupBy({
      by: ["status"],
      where,
      _count: true,
    }),
    prisma.project.groupBy({
      by: ["liquidationStatus"],
      where,
      _count: true,
    }),
  ]);

  return {
    name: "summarize_portal_metrics",
    data: {
      province: province ?? null,
      year: year ?? null,
      totalProjects: stats._count,
      dostFunding: restrictedValue(allowFunding, stats._sum.dostFunding ?? 0),
      totalFunding: restrictedValue(allowFunding, stats._sum.totalFunding ?? 0),
      amountDisbursed: restrictedValue(
        allowFunding,
        stats._sum.amountDisbursed ?? 0,
      ),
      amountLiquidated: restrictedValue(
        allowLiquidation,
        stats._sum.amountLiquidated ?? 0,
      ),
      beneficiaries: restrictedValue(
        allowBeneficiaries,
        stats._sum.noOfIndividualBeneficiaries ?? 0,
      ),
      byStatus: statuses.map((item) => ({
        status: item.status,
        count: item._count,
      })),
      byLiquidation: allowLiquidation
        ? liquidation.map((item) => ({
            liquidationStatus: item.liquidationStatus,
            count: item._count,
          }))
        : RESTRICTED_VALUE,
    },
  };
}

const TOOL_EXECUTORS: Record<string, ToolExecutor> = {
  get_project_details: getProjectDetails,
  get_overdue_projects: getOverdueProjects,
  compare_provinces: compareProvinces,
  get_top_projects: getTopProjects,
  compare_years: compareYears,
  get_priority_projects: getPriorityProjects,
  summarize_portal_metrics: summarizeMetrics,
};

export const CHAT_FUNCTION_TOOLS: Tool[] = [
  {
    functionDeclarations: [
      {
        name: "get_project_details",
        description:
          "Look up one or more authorized CEST projects by code, title, agency, municipality, or province.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            query: {
              type: SchemaType.STRING,
              description: "Project code, title, or search term.",
            },
            limit: {
              type: SchemaType.INTEGER,
              description: "Maximum number of matches to return.",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "get_overdue_projects",
        description:
          "Return overdue or for-liquidation projects whose liquidation due date has already passed.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            province: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...PROVINCE_ENUM],
              description: "Optional province filter.",
            },
            limit: {
              type: SchemaType.INTEGER,
              description: "Maximum number of projects to return.",
            },
          },
        },
      },
      {
        name: "compare_provinces",
        description:
          "Compare project count, funding, liquidation amount, and beneficiaries across provinces.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            provinces: {
              type: SchemaType.ARRAY,
              description: "List of provinces to compare.",
              items: {
                type: SchemaType.STRING,
                format: "enum",
                enum: [...PROVINCE_ENUM],
              },
            },
            year: {
              type: SchemaType.INTEGER,
              description: "Optional year filter.",
            },
          },
        },
      },
      {
        name: "get_top_projects",
        description:
          "Return a ranked list of projects by funding, beneficiaries, liquidated amount, upcoming deadlines, or overdue priority.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            metric: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...RANKING_METRICS],
              description: "Ranking metric to use.",
            },
            province: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...PROVINCE_ENUM],
              description: "Optional province filter.",
            },
            year: {
              type: SchemaType.INTEGER,
              description: "Optional year filter.",
            },
            limit: {
              type: SchemaType.INTEGER,
              description: "Maximum number of projects to return.",
            },
          },
          required: ["metric"],
        },
      },
      {
        name: "compare_years",
        description:
          "Compare project counts, funding, liquidation amount, and beneficiaries across years, optionally within a province.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            province: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...PROVINCE_ENUM],
              description: "Optional province filter.",
            },
            years: {
              type: SchemaType.ARRAY,
              description: "Optional list of years to compare.",
              items: { type: SchemaType.INTEGER },
            },
          },
        },
      },
      {
        name: "get_priority_projects",
        description:
          "Return projects that likely need monitoring attention, prioritizing overdue and for-liquidation records.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            province: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...PROVINCE_ENUM],
              description: "Optional province filter.",
            },
            limit: {
              type: SchemaType.INTEGER,
              description: "Maximum number of projects to return.",
            },
          },
        },
      },
      {
        name: "summarize_portal_metrics",
        description:
          "Summarize key CEST portal metrics including total projects, funding, liquidation, and beneficiaries.",
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            province: {
              type: SchemaType.STRING,
              format: "enum",
              enum: [...PROVINCE_ENUM],
              description: "Optional province filter.",
            },
            year: {
              type: SchemaType.INTEGER,
              description: "Optional year filter.",
            },
          },
        },
      },
    ],
  },
];

export const CHAT_FUNCTION_TOOL_CONFIG = {
  functionCallingConfig: {
    mode: FunctionCallingMode.AUTO,
  },
};

export async function executeChatFunctionCalls(
  functionCalls: FunctionCall[],
  viewer?: User,
): Promise<Part[]> {
  return (await executeChatFunctionCallsDetailed(functionCalls, viewer)).parts;
}

export async function executeChatFunctionCallsDetailed(
  functionCalls: FunctionCall[],
  viewer?: User,
): Promise<ToolExecutionResult> {
  const parts: Part[] = [];
  const markdownBlocks: string[] = [];

  for (const call of functionCalls) {
    const executor = TOOL_EXECUTORS[call.name];
    if (!executor) continue;

    const result = await executor(
      (call.args as Record<string, unknown>) ?? {},
      viewer,
    );
    markdownBlocks.push(formatToolResultMarkdown(result));
    parts.push({
      functionResponse: {
        name: call.name,
        response: result.data,
      },
    });
  }

  return {
    parts,
    markdown: markdownBlocks.join("\n\n---\n\n"),
  };
}
