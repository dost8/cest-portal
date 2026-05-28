import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { resolvePageContext } from "@/lib/chat-page-context";
import { dbCache } from "@/lib/db-cache";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import {
  getProjectVisibilityFilter,
  getScopedProvince,
} from "@/lib/permissions";
import type { User } from "@/lib/types";

export type Intent =
  | "overview"
  | "project_lookup"
  | "province_breakdown"
  | "funding_summary"
  | "liquidation_status"
  | "budget_allocation"
  | "beneficiary_stats"
  | "donation_status"
  | "logbook_info"
  | "doc_checklist"
  | "deadline_alert"
  | "year_filter"
  | "comparison"
  | "page_help"
  | "greeting"
  | "help"
  | "general";

interface IntentResult {
  intents: Intent[];
  province?: string;
  year?: number;
  searchTerm?: string;
}

function hasFilterValues(filter: Record<string, unknown>) {
  return Object.keys(filter).length > 0;
}

function normalizeProjectFilters(filters: Record<string, unknown>) {
  const normalized = { ...filters };
  const province = normalized.province;

  if (typeof province === "string") {
    normalized.province = normalizeProvinceValue(province) ?? province;
  } else if (
    province &&
    typeof province === "object" &&
    "in" in province &&
    Array.isArray((province as { in?: unknown }).in)
  ) {
    normalized.province = {
      ...province,
      in: (province as { in: unknown[] }).in.map((item) =>
        typeof item === "string"
          ? (normalizeProvinceValue(item) ?? item)
          : item,
      ),
    };
  }

  return normalized;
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
  const normalizedFilters = normalizeProjectFilters(filters);

  if (hasFilterValues(visibility)) clauses.push(visibility);
  if (hasFilterValues(normalizedFilters)) clauses.push(normalizedFilters);

  return clauses.length === 1 ? clauses[0] : { AND: clauses };
}

function resolveAuthorizedProvince(
  viewer: User | undefined,
  requested?: string,
) {
  const scopedProvince = normalizeProvinceValue(
    viewer ? getScopedProvince(viewer) : null,
  );
  const requestedProvince = normalizeProvinceValue(requested) ?? requested;

  if (
    scopedProvince &&
    requestedProvince &&
    scopedProvince !== requestedProvince
  ) {
    return {
      province: scopedProvince,
      deniedRequestedProvince: requestedProvince,
    };
  }

  return { province: scopedProvince ?? requestedProvince };
}

function hasAnyDataPermission(viewer: User | undefined, permissions: string[]) {
  if (!viewer) return false;
  return permissions.some((permission) =>
    hasPermission(viewer, permission as any),
  );
}

function canViewFundingData(viewer?: User) {
  return hasAnyDataPermission(viewer, [
    Permissions.PROJECT_FUNDING_VIEW,
    Permissions.BUDGET_VIEW,
    Permissions.FUND_UTIL_VIEW,
  ]);
}

function canViewLiquidationData(viewer?: User) {
  return hasAnyDataPermission(viewer, [Permissions.PROJECT_LIQUIDATION_VIEW]);
}

function canViewBeneficiaryData(viewer?: User) {
  return hasAnyDataPermission(viewer, [Permissions.PROJECT_BENEFICIARIES_VIEW]);
}

function canViewBudgetData(viewer?: User) {
  return hasAnyDataPermission(viewer, [Permissions.BUDGET_VIEW]);
}

function canViewDonationData(viewer?: User) {
  return hasAnyDataPermission(viewer, [
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_DONATION_VIEW,
  ]);
}

function money(value: unknown) {
  return `PHP ${(typeof value === "number" ? value : 0).toLocaleString()}`;
}

function toMarkdownTable(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const header = `| ${headers.join(" | ")} |`;
  const divider = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows
    .map((row) => `| ${row.map((cell) => String(cell ?? "N/A")).join(" | ")} |`)
    .join("\n");
  return [header, divider, body].filter(Boolean).join("\n");
}

function permissionDeniedContext(area: string) {
  return `--- ${area.toUpperCase()} ---
I'm sorry, but I cannot provide that information because it may be outside your authorized access. Please contact the system administrator or request proper permission.`;
}

const PROVINCES = [
  "Biliran",
  "Leyte",
  "Southern Leyte",
  "Eastern Samar",
  "Northern Samar",
  "Samar",
];

const PROVINCE_CODE_BY_NAME: Record<string, string> = {
  biliran: "BILIRAN",
  leyte: "LEYTE",
  "southern leyte": "SOUTHERN_LEYTE",
  samar: "SAMAR",
  "eastern samar": "EASTERN_SAMAR",
  "northern samar": "NORTHERN_SAMAR",
};

const PROVINCE_LABEL_BY_CODE: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
};

const PROVINCE_ALIASES: Record<string, string> = {
  "western samar": "Samar",
  "samar (western)": "Samar",
  "west samar": "Samar",
  "so. leyte": "Southern Leyte",
  "so leyte": "Southern Leyte",
  "s. leyte": "Southern Leyte",
  "e. samar": "Eastern Samar",
  "e samar": "Eastern Samar",
  "n. samar": "Northern Samar",
  "n samar": "Northern Samar",
  "w. samar": "Samar",
};

function normalizeProvinceValue(
  value: string | undefined | null,
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const upperCode = trimmed.toUpperCase().replace(/[\s-]+/g, "_");
  if (PROVINCE_LABEL_BY_CODE[upperCode]) return upperCode;

  return PROVINCE_CODE_BY_NAME[trimmed.toLowerCase()];
}

function provinceLabel(value: string | undefined | null): string {
  if (!value) return "N/A";
  const code = normalizeProvinceValue(value) ?? value;
  return PROVINCE_LABEL_BY_CODE[code] ?? value;
}

export function detectIntent(message: string): IntentResult {
  const lower = message.toLowerCase().trim();
  const intents: Intent[] = [];
  let province: string | undefined;
  let year: number | undefined;
  let searchTerm: string | undefined;

  for (const [alias, canonical] of Object.entries(PROVINCE_ALIASES)) {
    if (lower.includes(alias)) {
      province = canonical;
      break;
    }
  }
  if (!province) {
    for (const p of PROVINCES) {
      if (lower.includes(p.toLowerCase())) {
        province = p;
        break;
      }
    }
  }

  const yearMatch = lower.match(/\b(20[12]\d)\b/);
  if (yearMatch) year = parseInt(yearMatch[1]);

  const greetings =
    /^(hi|hello|hey|good\s*(morning|afternoon|evening)|kumusta|musta|magandang|yo|sup)\b/;
  if (greetings.test(lower)) intents.push("greeting");

  const helpWords =
    /\b(help|what can you|how do i|what do you|capabilities|commands|features|ano.*magagawa)\b/;
  if (helpWords.test(lower)) intents.push("help");

  if (
    /\b(this page|current page|on this page|use this page|how to use this page|what can i do here|how does this page work|guide me on this page)\b/.test(
      lower,
    )
  ) {
    intents.push("page_help");
  }

  if (
    /\b(overview|summary|dashboard|overall|lahat|stats|statistics|snapshot|big picture|at a glance)\b/.test(
      lower,
    )
  ) {
    intents.push("overview");
  }

  if (
    /\b(project|cest[\s-]?code|specific|find|search|look\s*up|check|details|info about|tell me about)\b/.test(
      lower,
    )
  ) {
    intents.push("project_lookup");
    const searchPatterns = [
      /(?:project|cest[\s-]?code)\s+([A-Z0-9][\w-]+)/i,
      /(?:about|find|search|look\s*up|check|details\s*(?:of|for|on)?)\s+(?:project\s+)?["']?([^"'?,]+)["']?/i,
      /(?:status|info|details)\s+(?:of|for|on)\s+["']?([^"'?,]+)["']?/i,
      /["']([^"']+)["']/,
    ];
    for (const pattern of searchPatterns) {
      const match = message.match(pattern);
      if (match) {
        searchTerm = match[1].trim();
        break;
      }
    }
  }

  if (
    /\b(province|provinces|per\s*province|by\s*province|provincial|breakdown\s*by|region)\b/.test(
      lower,
    ) ||
    province
  ) {
    intents.push("province_breakdown");
  }

  if (
    /\b(fund|funding|money|budget|disbursed|amount|php|peso|pera|allocation|allot|invest|financial|cost|expense)\b/.test(
      lower,
    )
  ) {
    if (/\b(budget|allocat|allot)/i.test(lower)) {
      intents.push("budget_allocation");
    } else {
      intents.push("funding_summary");
    }
  }

  if (
    /\b(liquidat|overdue|due\s*date|deadline|past\s*due|unliquidated|for\s*liquidation|partially)\b/.test(
      lower,
    )
  ) {
    intents.push("liquidation_status");
    if (/\b(deadline|due|overdue|past\s*due|upcoming)\b/.test(lower)) {
      intents.push("deadline_alert");
    }
  }

  if (
    /\b(beneficiar|people|community|communities|farmer|fisherfolk|pwd|senior|male|female|gender|served|reached|impact)\b/.test(
      lower,
    )
  ) {
    intents.push("beneficiary_stats");
  }

  if (
    /\b(donat|donation|registry|equipment|par|tafr|ptr|itr|endorsement|letter\s*request)\b/.test(
      lower,
    )
  ) {
    intents.push("donation_status");
  }

  if (
    /\b(logbook|document|incoming|outgoing|internal|correspondence|letter|memo)\b/.test(
      lower,
    )
  ) {
    intents.push("logbook_info");
  }

  if (
    /\b(doc\s*checklist|liquidation\s*doc|afr|terminal\s*report|lep|rci|jev|cert.*completion|form\s*14)\b/.test(
      lower,
    )
  ) {
    intents.push("doc_checklist");
  }

  if (
    /\b(compar|vs|versus|difference|between|higher|lower|most|least|top|bottom|rank)\b/.test(
      lower,
    )
  ) {
    intents.push("comparison");
  }

  if (year && intents.length === 0) intents.push("year_filter");

  if (intents.length === 0 && !province && !year) {
    intents.push("general");
  }
  if (intents.length === 0 && (province || year)) {
    intents.push("overview");
  }

  return { intents, province, year, searchTerm };
}

async function getCoreSummary(viewer?: User) {
  const scopedProvince = viewer ? getScopedProvince(viewer) : null;
  const canViewFunding = canViewFundingData(viewer);
  const canViewLiquidation = canViewLiquidationData(viewer);
  const cacheKey = [
    "chatbot:core-summary",
    viewer?.id ?? "anonymous",
    scopedProvince ?? "all",
    canViewFunding ? "funding" : "no-funding",
    canViewLiquidation ? "liquidation" : "no-liquidation",
  ].join(":");

  return dbCache.get(
    cacheKey,
    async () => {
      const projectWhere = buildProjectWhere(viewer);
      const [stats, statusBreakdown, provinceBreakdown, liquidationBreakdown] =
        await Promise.all([
          prisma.project.aggregate({
            where: projectWhere,
            _count: true,
            _sum: {
              dostFunding: true,
              totalFunding: true,
              counterpartFunding: true,
              amountDisbursed: true,
              amountLiquidated: true,
            },
          }),
          prisma.project.groupBy({
            by: ["status"],
            where: projectWhere,
            _count: true,
          }),
          prisma.project.groupBy({
            by: ["province"],
            where: projectWhere,
            _count: true,
            _sum: { dostFunding: true, totalFunding: true },
          }),
          prisma.project.groupBy({
            by: ["liquidationStatus"],
            where: projectWhere,
            _count: true,
          }),
        ]);

      return `--- AUTHORIZED CORE SUMMARY (${new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" })}) ---
Total Projects: ${stats._count}
${
  canViewFunding
    ? `DOST Funding: ${money(stats._sum.dostFunding || 0)}
Total Funding: ${money(stats._sum.totalFunding || 0)}
Counterpart: ${money(stats._sum.counterpartFunding || 0)}
Disbursed: ${money(stats._sum.amountDisbursed || 0)}
${canViewLiquidation ? `Liquidated: ${money(stats._sum.amountLiquidated || 0)}` : "Liquidated: omitted because no authorized liquidation scope was provided."}`
    : "Funding figures: omitted because no authorized funding scope was provided."
}

By Status: ${statusBreakdown.map((s) => `${s.status}=${s._count}`).join(", ")}
By Province: ${provinceBreakdown.map((p) => `${p.province}=${p._count}${canViewFunding ? ` (${money(p._sum.dostFunding || 0)})` : ""}`).join(", ")}
${canViewLiquidation ? `Liquidation: ${liquidationBreakdown.map((l) => `${l.liquidationStatus}=${l._count}`).join(", ")}` : "Liquidation: omitted because no authorized liquidation scope was provided."}`;
    },
    2 * 60 * 1000,
  );
}

async function getProvinceDeep(province: string, viewer?: User) {
  const authorizedProvince = resolveAuthorizedProvince(viewer, province);
  const effectiveProvince = authorizedProvince.province;
  const projectWhere = buildProjectWhere(
    viewer,
    effectiveProvince ? { province: effectiveProvince } : {},
  );
  const canFunding = canViewFundingData(viewer);
  const canLiquidation = canViewLiquidationData(viewer);
  const canBeneficiaries = canViewBeneficiaryData(viewer);
  const canBudget = canViewBudgetData(viewer);
  const canDonation = canViewDonationData(viewer);

  const [projects, budget, donation] = await Promise.all([
    prisma.project.findMany({
      where: projectWhere,
      select: {
        cestCode: true,
        title: true,
        status: true,
        liquidationStatus: true,
        dostFunding: true,
        totalFunding: true,
        year: true,
        implementingAgency: true,
        projectStart: true,
        projectEnd: true,
        liquidationDueDate: true,
        noOfIndividualBeneficiaries: true,
      },
      orderBy: { year: "desc" },
      take: 100,
    }),
    canBudget
      ? prisma.budgetAllocation.findMany({
          where: effectiveProvince
            ? { province: effectiveProvince }
            : undefined,
          orderBy: { year: "desc" },
        })
      : Promise.resolve([]),
    canDonation
      ? prisma.donationRegistry.count({
          where: effectiveProvince
            ? { province: effectiveProvince }
            : undefined,
        })
      : Promise.resolve(null),
  ]);

  const statusCounts = projects.reduce(
    (acc, p) => {
      acc[p.status] = (acc[p.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return `--- ${(effectiveProvince || province).toUpperCase()} AUTHORIZED DEEP DIVE ---
${authorizedProvince.deniedRequestedProvince ? `Requested province "${authorizedProvince.deniedRequestedProvince}" was outside the user's province scope, so results were limited to "${effectiveProvince}".\n` : ""}Projects: ${projects.length} total | ${Object.entries(
    statusCounts,
  )
    .map(([k, v]) => `${k}=${v}`)
    .join(", ")}
${canFunding ? `Total DOST Funding: ${money(projects.reduce((s, p) => s + (p.dostFunding || 0), 0))}` : "Funding figures: omitted because no authorized funding scope was provided."}
${canBeneficiaries ? `Total Beneficiaries: ${projects.reduce((s, p) => s + (p.noOfIndividualBeneficiaries || 0), 0).toLocaleString()}` : "Beneficiary figures: omitted because no authorized beneficiary scope was provided."}

${canDonation ? `Donation Registry Entries: ${donation ?? 0}` : "Donation registry details: omitted because no authorized donation scope was provided."}

Budget History:
${canBudget ? budget.map((b) => `  ${b.year}: Allotted ${money(b.allotted)}, Utilized ${money(b.actualUtilized)}, DOST Invested ${money(b.dostInvested)}`).join("\n") || "  No budget records" : "  Budget allocation details omitted because no authorized budget scope was provided."}

Recent/Latest Projects (capped at 100):
${projects
  .map((p) => {
    const parts = [
      `${p.cestCode} - "${p.title}"`,
      p.status,
      `Year: ${p.year}`,
      `Agency: ${p.implementingAgency}`,
    ];
    if (canLiquidation) parts.splice(2, 0, `Liq: ${p.liquidationStatus}`);
    if (canFunding) parts.push(money(p.dostFunding || 0));
    if (canLiquidation && p.liquidationDueDate)
      parts.push(
        `Due: ${new Date(p.liquidationDueDate).toLocaleDateString("en-PH")}`,
      );
    return `  ${parts.join(" | ")}`;
  })
  .join("\n")}`;
}

async function getFundingDeep(province?: string, year?: number, viewer?: User) {
  if (!canViewFundingData(viewer)) {
    return permissionDeniedContext("Funding Summary");
  }
  const canLiquidation = canViewLiquidationData(viewer);
  const canBudget = canViewBudgetData(viewer);

  const authorizedProvince = resolveAuthorizedProvince(viewer, province);
  const projectFilters: Record<string, unknown> = {};
  const budgetWhere: Record<string, unknown> = {};
  if (authorizedProvince.province) {
    projectFilters.province = authorizedProvince.province;
    budgetWhere.province = authorizedProvince.province;
  }
  if (year) {
    projectFilters.year = year;
    budgetWhere.year = year;
  }
  const projectWhere = buildProjectWhere(viewer, projectFilters);

  const [projects, budgets] = await Promise.all([
    prisma.project.groupBy({
      by: ["province", "year"],
      where: projectWhere,
      _sum: {
        dostFunding: true,
        totalFunding: true,
        counterpartFunding: true,
        amountDisbursed: true,
        amountLiquidated: true,
      },
      _count: true,
    }),
    prisma.budgetAllocation.findMany({
      where: Object.keys(budgetWhere).length > 0 ? budgetWhere : undefined,
      orderBy: [{ year: "desc" }, { province: "asc" }],
    }),
  ]);

  return `--- AUTHORIZED FUNDING SUMMARY${authorizedProvince.province ? ` (${authorizedProvince.province})` : ""}${year ? ` (${year})` : ""} ---
${authorizedProvince.deniedRequestedProvince ? `Requested province "${authorizedProvince.deniedRequestedProvince}" was outside the user's province scope, so results were limited to "${authorizedProvince.province}".\n` : ""}Project Funding by Province/Year:
${projects
  .map((p) => {
    const parts = [
      `${p.province} (${p.year}): ${p._count} projects`,
      `DOST ${money(p._sum.dostFunding || 0)}`,
      `Total ${money(p._sum.totalFunding || 0)}`,
      `Counterpart ${money(p._sum.counterpartFunding || 0)}`,
      `Disbursed ${money(p._sum.amountDisbursed || 0)}`,
    ];
    if (canLiquidation)
      parts.push(`Liquidated ${money(p._sum.amountLiquidated || 0)}`);
    return `  ${parts.join(" | ")}`;
  })
  .join("\n")}
${canLiquidation ? "" : "Liquidated figures omitted because no authorized liquidation scope was provided."}

Budget Allocations:
${canBudget ? budgets.map((b) => `  ${b.province} (${b.year}): Allotted ${money(b.allotted)} | CII/GIA ${money(b.ciiGia)} | Leverage ${money(b.leverageFund)} | DOST Invested ${money(b.dostInvested)} | Utilized ${money(b.actualUtilized)} | Counterpart ${money(b.counterpart)}`).join("\n") || "  No budget records" : "  Budget allocation details omitted because no authorized budget scope was provided."}`;
}

async function getLiquidationDeep(province?: string, viewer?: User) {
  const canLiquidation = canViewLiquidationData(viewer);
  const canChecklist = hasAnyDataPermission(viewer, [
    Permissions.CHECKLIST_DOC_VIEW,
  ]);
  const canFunding = canViewFundingData(viewer);

  if (!canLiquidation && !canChecklist) {
    return permissionDeniedContext("Liquidation Summary");
  }
  const authorizedProvince = resolveAuthorizedProvince(viewer, province);
  const projectWhere = buildProjectWhere(
    viewer,
    authorizedProvince.province
      ? { province: authorizedProvince.province }
      : {},
  );

  const [overdue, upcoming, docChecklist] = await Promise.all([
    canLiquidation
      ? prisma.project.findMany({
          where: {
            AND: [
              projectWhere,
              {
                liquidationStatus: { in: ["FOR_LIQUIDATION", "OVERDUE"] },
                liquidationDueDate: { lt: new Date() },
              },
            ],
          },
          select: {
            cestCode: true,
            title: true,
            province: true,
            liquidationDueDate: true,
            liquidationStatus: true,
            dostFunding: true,
          },
          orderBy: { liquidationDueDate: "asc" },
          take: 50,
        })
      : Promise.resolve([]),
    canLiquidation
      ? prisma.project.findMany({
          where: {
            AND: [
              projectWhere,
              {
                liquidationStatus: { not: "LIQUIDATED" },
                liquidationDueDate: { gte: new Date() },
              },
            ],
          },
          select: {
            cestCode: true,
            title: true,
            province: true,
            liquidationDueDate: true,
            liquidationStatus: true,
            dostFunding: true,
          },
          orderBy: { liquidationDueDate: "asc" },
          take: 15,
        })
      : Promise.resolve([]),
    canChecklist
      ? prisma.liquidationDocChecklist.findMany({
          where: { project: projectWhere },
          select: {
            status: true,
            afr: true,
            terminalReports: true,
            par: true,
            lep: true,
            rci: true,
            project: { select: { title: true, province: true } },
          },
          orderBy: { updatedAt: "desc" },
          take: 80,
        })
      : Promise.resolve([]),
  ]);

  return `--- AUTHORIZED LIQUIDATION SUMMARY${authorizedProvince.province ? ` (${authorizedProvince.province})` : ""} ---
${authorizedProvince.deniedRequestedProvince ? `Requested province "${authorizedProvince.deniedRequestedProvince}" was outside the user's province scope, so results were limited to "${authorizedProvince.province}".\n` : ""}Overdue (showing up to 50, ${overdue.length} returned):
${canLiquidation ? overdue.map((p) => `  ${p.cestCode} - "${p.title}" | ${p.province} | Due: ${p.liquidationDueDate ? new Date(p.liquidationDueDate).toLocaleDateString("en-PH") : "N/A"}${canFunding ? ` | ${money(p.dostFunding || 0)}` : ""}`).join("\n") || "  None overdue" : "  Omitted because no authorized liquidation scope was provided."}

Upcoming Deadlines (${upcoming.length}):
${canLiquidation ? upcoming.map((p) => `  ${p.cestCode} - "${p.title}" | ${p.province} | Due: ${p.liquidationDueDate ? new Date(p.liquidationDueDate).toLocaleDateString("en-PH") : "N/A"} | Status: ${p.liquidationStatus}`).join("\n") || "  None upcoming" : "  Omitted because no authorized liquidation scope was provided."}

Doc Checklist (showing up to 80, ${docChecklist.length} returned):
${canChecklist ? docChecklist.map((d: any) => `  "${d.project?.title || "N/A"}" | ${d.project?.province || "N/A"} | Status: ${d.status} | AFR:${d.afr ? "Y" : "N"} TR:${d.terminalReports ? "Y" : "N"} PAR:${d.par ? "Y" : "N"} LEP:${d.lep ? "Y" : "N"} RCI:${d.rci ? "Y" : "N"}`).join("\n") || "  No doc checklist records" : "  Omitted because no authorized checklist scope was provided."}`;
}

async function getBeneficiaryDeep(province?: string, viewer?: User) {
  if (!hasAnyDataPermission(viewer, [Permissions.PROJECT_BENEFICIARIES_VIEW])) {
    return permissionDeniedContext("Beneficiary Summary");
  }
  const authorizedProvince = resolveAuthorizedProvince(viewer, province);
  const where = buildProjectWhere(
    viewer,
    authorizedProvince.province
      ? { province: authorizedProvince.province }
      : {},
  );

  const [aggregate, byProvince] = await Promise.all([
    prisma.project.aggregate({
      where,
      _sum: {
        individualBeneficiariesMale: true,
        individualBeneficiariesFemale: true,
        noOfIndividualBeneficiaries: true,
        noOfGroupBeneficiaries: true,
        noOfCommunities: true,
        pwdBeneficiaries: true,
        seniorCitizenBeneficiaries: true,
        farmerBeneficiaries: true,
        fisherfolkBeneficiaries: true,
        personsDeprivedOfLiberty: true,
        fourPsCount: true,
      },
    }),
    province
      ? Promise.resolve([])
      : prisma.project.groupBy({
          by: ["province"],
          where: buildProjectWhere(viewer),
          _sum: {
            noOfIndividualBeneficiaries: true,
            noOfGroupBeneficiaries: true,
            noOfCommunities: true,
          },
        }),
  ]);

  const s = aggregate._sum;
  return `--- AUTHORIZED BENEFICIARY STATISTICS${authorizedProvince.province ? ` (${authorizedProvince.province})` : ""} ---
${authorizedProvince.deniedRequestedProvince ? `Requested province "${authorizedProvince.deniedRequestedProvince}" was outside the user's province scope, so results were limited to "${authorizedProvince.province}".\n` : ""}Individual Beneficiaries: ${s.noOfIndividualBeneficiaries?.toLocaleString() || 0}
  Male: ${s.individualBeneficiariesMale?.toLocaleString() || 0}
  Female: ${s.individualBeneficiariesFemale?.toLocaleString() || 0}
Group Beneficiaries: ${s.noOfGroupBeneficiaries?.toLocaleString() || 0}
Communities Served: ${s.noOfCommunities?.toLocaleString() || 0}
PWD: ${s.pwdBeneficiaries?.toLocaleString() || 0}
Senior Citizens: ${s.seniorCitizenBeneficiaries?.toLocaleString() || 0}
Farmers: ${s.farmerBeneficiaries?.toLocaleString() || 0}
Fisherfolk: ${s.fisherfolkBeneficiaries?.toLocaleString() || 0}
Persons Deprived of Liberty: ${s.personsDeprivedOfLiberty?.toLocaleString() || 0}
4Ps Beneficiaries: ${s.fourPsCount?.toLocaleString() || 0}
${!province && byProvince.length > 0 ? `\nBy Province:\n${byProvince.map((p) => `  ${p.province}: ${p._sum.noOfIndividualBeneficiaries?.toLocaleString() || 0} individuals, ${p._sum.noOfGroupBeneficiaries?.toLocaleString() || 0} groups, ${p._sum.noOfCommunities?.toLocaleString() || 0} communities`).join("\n")}` : ""}`;
}

async function getDonationDeep(province?: string, viewer?: User) {
  if (
    !hasAnyDataPermission(viewer, [
      Permissions.DONATION_VIEW,
      Permissions.PROJECT_DONATION_VIEW,
    ])
  ) {
    return permissionDeniedContext("Donation Registry");
  }
  const authorizedProvince = resolveAuthorizedProvince(viewer, province);
  const projectWhere = buildProjectWhere(
    viewer,
    authorizedProvince.province
      ? { province: authorizedProvince.province }
      : {},
  );

  const donations = await prisma.donationRegistry.findMany({
    where: {
      ...(authorizedProvince.province
        ? { province: authorizedProvince.province }
        : {}),
      project: projectWhere,
    },
    include: {
      project: {
        select: { cestCode: true, title: true, status: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  return `--- AUTHORIZED DONATION REGISTRY${authorizedProvince.province ? ` (${authorizedProvince.province})` : ""} (showing up to 100, ${donations.length} returned) ---
${authorizedProvince.deniedRequestedProvince ? `Requested province "${authorizedProvince.deniedRequestedProvince}" was outside the user's province scope, so results were limited to "${authorizedProvince.province}".\n` : ""}
${
  donations
    .map(
      (d) => `  ${d.project.cestCode} - "${d.project.title}" | ${d.province}
    Letter Request: ${d.letterRequest} | Endorsement: ${d.endorsement} | Equipment List: ${d.equipmentList}
    PAR: ${d.par} | TAFR: ${d.tafr} | PTR: ${d.ptr} | ITR: ${d.itr}`,
    )
    .join("\n") || "  No donation records"
}`;
}

async function getLogbookDeep(viewer?: User) {
  if (!hasAnyDataPermission(viewer, [Permissions.LOGBOOK_VIEW])) {
    return permissionDeniedContext("E-Logbook");
  }

  const allEntries = await (prisma as any).logbook.findMany({
    orderBy: { date: "desc" },
    take: 45,
    select: {
      type: true,
      code: true,
      date: true,
      documentTitle: true,
      documentType: true,
      status: true,
      source: true,
      amount: true,
    },
  });

  const internal = allEntries
    .filter((e: any) => e.type === "internal")
    .slice(0, 15);
  const incoming = allEntries
    .filter((e: any) => e.type === "incoming")
    .slice(0, 15);
  const outgoing = allEntries
    .filter((e: any) => e.type === "outgoing")
    .slice(0, 15);

  return `--- E-LOGBOOK DETAILS ---
Internal (${internal.length} recent):
${internal.map((d: any) => `  ${d.code} | ${new Date(d.date).toLocaleDateString("en-PH")} | "${d.documentTitle}" | Type: ${d.documentType || "N/A"} | Status: ${d.status}`).join("\n") || "  No records"}

Incoming (${incoming.length} recent):
${incoming.map((d: any) => `  ${d.code} | ${new Date(d.date).toLocaleDateString("en-PH")} | "${d.documentTitle}" | From: ${d.source || "N/A"} | Status: ${d.status}${d.amount ? ` | PHP ${d.amount.toLocaleString()}` : ""}`).join("\n") || "  No records"}

Outgoing (${outgoing.length} recent):
${outgoing.map((d: any) => `  ${d.code} | ${new Date(d.date).toLocaleDateString("en-PH")} | "${d.documentTitle}" | Type: ${d.documentType || "N/A"} | Status: ${d.status}${d.amount ? ` | PHP ${d.amount.toLocaleString()}` : ""}`).join("\n") || "  No records"}`;
}

function getCapabilityHelpContext(pagePath?: string) {
  const pageContext = resolvePageContext(pagePath);
  const scopeSummary = [
    "project lookup and project summaries",
    "funding, budget, and utilization analysis",
    "liquidation and deadline monitoring",
    "beneficiary, donation, and document summaries",
    "page-aware guidance for the current module",
  ];

  const examples = pageContext?.sampleQuestions ?? [
    "Give me a quick overview of all CEST projects",
    "Which projects have overdue liquidation?",
    "Show funding breakdown by province",
  ];

  const pageLine = pageContext
    ? `Current Module: ${pageContext.helpTitle} | ${pageContext.description}`
    : "Current Module: No specific page context was provided.";

  return `--- CHATBOT CAPABILITIES ---
${pageLine}
Supported Help:
${scopeSummary.map((item) => `- ${item}`).join("\n")}

Recommended Questions:
${examples
  .slice(0, 3)
  .map((item) => `- ${item}`)
  .join("\n")}`;
}

function getGreetingContext(pagePath?: string) {
  const pageContext = resolvePageContext(pagePath);
  const samples = pageContext?.sampleQuestions ?? [
    "Show funding breakdown by province",
    "Which projects have overdue liquidation?",
  ];

  return `--- GREETING GUIDANCE ---
Reply briefly, then offer help with a portal task.
${pageContext ? `Current page focus: ${pageContext.description}` : "No specific page context was provided."}
Suggested follow-up prompts:
${samples
  .slice(0, 2)
  .map((item) => `- ${item}`)
  .join("\n")}`;
}

function getPageHelpContext(pagePath?: string) {
  const pageContext = resolvePageContext(pagePath);
  if (!pageContext) {
    return `--- PAGE GUIDANCE ---
No recognized page context was provided. Offer general CEST Portal guidance and suggest questions about projects, funding, deadlines, or reports.`;
  }

  return `--- PAGE GUIDANCE ---
Module: ${pageContext.helpTitle}
About: ${pageContext.description}
You can help the user:
${pageContext.helpTopics.map((item) => `- ${item}`).join("\n")}

Example questions:
${pageContext.sampleQuestions
  .slice(0, 3)
  .map((item) => `- ${item}`)
  .join("\n")}`;
}

export async function getRelevantProjectsCondensed(
  intentResult: IntentResult,
  limit = 75,
  viewer?: User,
) {
  const search = intentResult.searchTerm?.trim();
  const canLiquidation = canViewLiquidationData(viewer);
  const where = buildProjectWhere(viewer, {
    ...(intentResult.province ? { province: intentResult.province } : {}),
    ...(intentResult.year ? { year: intentResult.year } : {}),
    ...(search
      ? {
          OR: [
            { cestCode: { contains: search, mode: "insensitive" as const } },
            { title: { contains: search, mode: "insensitive" as const } },
            {
              implementingAgency: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  });
  const projects = await prisma.project.findMany({
    where,
    select: {
      cestCode: true,
      title: true,
      province: true,
      status: true,
      liquidationStatus: true,
      year: true,
    },
    orderBy: [{ year: "desc" }, { updatedAt: "desc" }],
    take: limit,
  });

  return `--- AUTHORIZED RELEVANT PROJECT INDEX (showing up to ${limit}, ${projects.length} returned) ---
(Format: Code | Title | Prov | Year | Status${canLiquidation ? " | Liq" : ""})
${projects
  .map(
    (p) =>
      `${p.cestCode}|${p.title.substring(0, 40)}|${p.province}|${p.year}|${p.status}${canLiquidation ? `|${p.liquidationStatus}` : ""}`,
  )
  .join("\n")}`;
}

export function isProjectTableRequest(
  userQuery: string,
  intentResult: IntentResult,
) {
  const lower = userQuery.toLowerCase();
  return (
    (intentResult.intents.includes("project_lookup") ||
      Boolean(intentResult.province) ||
      Boolean(intentResult.year)) &&
    /\b(table|tabular|list|show|all|projects?)\b/.test(lower) &&
    !intentResult.intents.some((intent) =>
      [
        "funding_summary",
        "budget_allocation",
        "beneficiary_stats",
        "liquidation_status",
        "donation_status",
        "logbook_info",
      ].includes(intent),
    )
  );
}

export async function getProjectsTableMarkdown(
  intentResult: IntentResult,
  viewer?: User,
  limit = 50,
) {
  const canFunding = canViewFundingData(viewer);
  const canLiquidation = canViewLiquidationData(viewer);
  const canBeneficiaries = canViewBeneficiaryData(viewer);
  const scopedProvince = normalizeProvinceValue(
    viewer ? getScopedProvince(viewer) : null,
  );
  const requestedProvince = intentResult.province;
  const normalizedRequestedProvince =
    normalizeProvinceValue(requestedProvince) ?? requestedProvince;
  const effectiveProvince = scopedProvince ?? normalizedRequestedProvince;

  const filters: Record<string, unknown> = {};
  if (effectiveProvince) filters.province = effectiveProvince;
  if (intentResult.year) filters.year = intentResult.year;

  const projects = await prisma.project.findMany({
    where: buildProjectWhere(viewer, filters),
    select: {
      cestCode: true,
      title: true,
      province: true,
      municipality: true,
      year: true,
      status: true,
      implementingAgency: true,
      liquidationStatus: true,
      dostFunding: true,
      noOfIndividualBeneficiaries: true,
    },
    orderBy: [{ year: "desc" }, { province: "asc" }, { title: "asc" }],
    take: limit,
  });

  const scopeNote =
    scopedProvince &&
    normalizedRequestedProvince &&
    scopedProvince !== normalizedRequestedProvince
      ? `\n\nRequested province **${provinceLabel(normalizedRequestedProvince)}** is outside your assigned province scope, so results are limited to **${provinceLabel(scopedProvince)}**.`
      : "";

  const title = `### Projects Table`;
  const summary = `Found **${projects.length}** project(s)${effectiveProvince ? ` in **${provinceLabel(effectiveProvince)}**` : ""}${intentResult.year ? ` for **${intentResult.year}**` : ""}.`;

  if (projects.length === 0) {
    return `${title}\n\n${summary}${scopeNote}\n\nNo matching authorized project records were found.`;
  }

  const headers = [
    "CEST Code",
    "Title",
    "Province",
    "Municipality",
    "Year",
    "Status",
    "Agency",
    ...(canLiquidation ? ["Liquidation"] : []),
    ...(canFunding ? ["DOST Funding"] : []),
    ...(canBeneficiaries ? ["Beneficiaries"] : []),
  ];

  const rows = projects.map((project) => [
    project.cestCode,
    project.title,
    provinceLabel(project.province),
    project.municipality,
    project.year,
    project.status,
    project.implementingAgency,
    ...(canLiquidation ? [project.liquidationStatus] : []),
    ...(canFunding ? [money(project.dostFunding ?? 0)] : []),
    ...(canBeneficiaries
      ? [(project.noOfIndividualBeneficiaries ?? 0).toLocaleString("en-PH")]
      : []),
  ]);

  return `${title}\n\n${summary}${scopeNote}\n\n${toMarkdownTable(headers, rows)}`;
}

function shouldIncludeProjectIndex(intentResult: IntentResult) {
  return (
    Boolean(intentResult.searchTerm) ||
    Boolean(intentResult.province) ||
    Boolean(intentResult.year) ||
    intentResult.intents.some((intent) =>
      ["project_lookup", "comparison", "province_breakdown"].includes(intent),
    )
  );
}

export async function buildIntentContext(
  intentResult: IntentResult,
  pagePath?: string,
  viewer?: User,
): Promise<string> {
  const { intents, province, year } = intentResult;
  const sections: string[] = [];

  const coreSummary = await getCoreSummary(viewer);
  sections.push(coreSummary);

  if (shouldIncludeProjectIndex(intentResult)) {
    sections.push(await getRelevantProjectsCondensed(intentResult, 75, viewer));
  }

  const fetchMap: Record<Intent, () => Promise<string>> = {
    overview: async () => {
      const [funding, liq, benef] = await Promise.all([
        getFundingDeep(province, year, viewer),
        getLiquidationDeep(province, viewer),
        getBeneficiaryDeep(province, viewer),
      ]);
      return [funding, liq, benef].join("\n\n");
    },
    province_breakdown: () =>
      province
        ? getProvinceDeep(province, viewer)
        : Promise.resolve(
            "Note: User asked about provinces but did not specify which one. The core summary already has per-province counts.",
          ),
    project_lookup: () => Promise.resolve(""),
    funding_summary: () => getFundingDeep(province, year, viewer),
    budget_allocation: () => getFundingDeep(province, year, viewer),
    liquidation_status: () => getLiquidationDeep(province, viewer),
    deadline_alert: () => getLiquidationDeep(province, viewer),
    beneficiary_stats: () => getBeneficiaryDeep(province, viewer),
    donation_status: () => getDonationDeep(province, viewer),
    logbook_info: () => getLogbookDeep(viewer),
    doc_checklist: () => getLiquidationDeep(province, viewer),
    year_filter: () =>
      Promise.resolve(
        "Year filter detected. Use the authorized project index above for project lists, or ask specifically for funding, liquidation, beneficiaries, or budget analysis.",
      ),
    comparison: async () => {
      const [funding, benef] = await Promise.all([
        getFundingDeep(undefined, year, viewer),
        getBeneficiaryDeep(undefined, viewer),
      ]);
      return [funding, benef].join("\n\n");
    },
    page_help: () => Promise.resolve(getPageHelpContext(pagePath)),
    greeting: () => Promise.resolve(getGreetingContext(pagePath)),
    help: () => Promise.resolve(getCapabilityHelpContext(pagePath)),
    general: () => Promise.resolve(""),
  };

  const seen = new Set<string>();
  const uniqueIntents = intents.filter((i) => {
    if (seen.has(i)) return false;
    seen.add(i);
    return true;
  });

  // Parallelize all intent context fetches for faster response
  const intentResults = await Promise.all(
    uniqueIntents.map(async (intent) => {
      const fn = fetchMap[intent as Intent];
      if (!fn) return "";
      try {
        return await fn();
      } catch (err) {
        logger.error(
          `[chat-context] Error fetching context for intent "${intent}":`,
          err,
        );
        return "";
      }
    }),
  );

  for (const result of intentResults) {
    if (result) sections.push(result);
  }

  return sections.join("\n\n");
}

export async function searchProjects(query: string, viewer?: User) {
  const canFunding = canViewFundingData(viewer);
  const canLiquidation = canViewLiquidationData(viewer);
  const canBeneficiaries = canViewBeneficiaryData(viewer);
  const canDonation = canViewDonationData(viewer);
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
    take: 8,
    select: {
      cestCode: true,
      title: true,
      province: true,
      municipality: true,
      status: true,
      liquidationStatus: true,
      donationStatus: true,
      dostFunding: true,
      totalFunding: true,
      counterpartFunding: true,
      implementingAgency: true,
      year: true,
      projectStart: true,
      projectEnd: true,
      liquidationDueDate: true,
      noOfIndividualBeneficiaries: true,
      noOfCommunities: true,
      technologyDeployed: true,
    },
  });

  if (projects.length === 0) return "";

  return `\n--- SEARCH RESULTS FOR "${query}" (${projects.length} found) ---\n${projects
    .map(
      (p) =>
        `${p.cestCode} - "${p.title}"
  Province: ${p.province}${p.municipality ? ` | Municipality: ${p.municipality}` : ""} | Year: ${p.year}
  Status: ${p.status}${canLiquidation ? ` | Liquidation: ${p.liquidationStatus}` : ""}${canDonation ? ` | Donation: ${p.donationStatus}` : ""}
  Agency: ${p.implementingAgency}
  ${canFunding ? `DOST Funding: ${money(p.dostFunding || 0)} | Total: ${money(p.totalFunding || 0)} | Counterpart: ${money(p.counterpartFunding || 0)}` : "Funding figures omitted because no authorized funding scope was provided."}
  Start: ${p.projectStart ? new Date(p.projectStart).toLocaleDateString("en-PH") : "N/A"} | End: ${p.projectEnd ? new Date(p.projectEnd).toLocaleDateString("en-PH") : "N/A"}
  ${canLiquidation ? `Liquidation Due: ${p.liquidationDueDate ? new Date(p.liquidationDueDate).toLocaleDateString("en-PH") : "N/A"}` : "Liquidation details omitted because no authorized liquidation scope was provided."}
  ${canBeneficiaries ? `Beneficiaries: ${p.noOfIndividualBeneficiaries?.toLocaleString() || 0} individuals | Communities: ${p.noOfCommunities || 0}` : "Beneficiary figures omitted because no authorized beneficiary scope was provided."}`,
    )
    .join("\n\n")}`;
}
