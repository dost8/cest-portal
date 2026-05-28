import type { Prisma } from "@prisma/client";
import type { ChecklistWorkspaceRow } from "@/components/checklists/checklist-workspace-client";
import {
  normalizeProjectRequirementEntriesForSections,
  projectTypeCategories,
  resolveProjectTypeCategory,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import {
  applyGiaRpmoEvaluationSignatories,
  createDefaultGiaRpmoEvaluationForm,
  parseProjectRequirementRemarksEnvelope,
  type GiaRpmoEvaluationSignatories,
} from "@/lib/gia-rpmo-evaluation-form";
import {
  createDefaultLiquidationDocumentLetterForm,
  parseLiquidationDocumentRemarksEnvelope,
} from "@/lib/liquidation-document-letter";
import { getProjectVisibilityFilter } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

type SortDirection = "asc" | "desc";

export interface ChecklistWorkspaceQuery {
  user: any;
  projectRequirementSections: ProjectRequirementSection[];
  giaEvaluationSignatories: GiaRpmoEvaluationSignatories;
  page?: number;
  pageSize?: number;
  search?: string | null;
  province?: string | null;
  year?: string | null;
  type?: string | null;
  requirements?: string | null;
  liquidation?: string | null;
  donation?: string | null;
  sortKey?: string | null;
  sortDirection?: SortDirection | null;
}

const LIQUIDATION_FIELDS = [
  "afr",
  "terminalReports",
  "par",
  "lep",
  "personnelList",
  "rci",
  "rd",
  "copyOfOr",
  "jev",
  "insuranceWarranty",
  "scheduleAP",
  "reportIncome",
  "certCompletion",
  "form14",
  "acctAfr",
  "acctLep",
] as const;

const DONATION_FIELDS = [
  "letterRequest",
  "endorsement",
  "equipmentList",
  "par",
  "tafr",
  "ptr",
  "itr",
] as const;

const toIso = (value: Date | null | undefined) => value?.toISOString() ?? null;

function parseRequirementEntries(
  entries: string | null | undefined,
  sections: ProjectRequirementSection[],
) {
  if (!entries) return {};

  try {
    return normalizeProjectRequirementEntriesForSections(
      JSON.parse(entries),
      sections,
    );
  } catch {
    return {};
  }
}

function getApplicableRequirementKeys(
  row: Pick<
    ChecklistWorkspaceRow,
    "projectType" | "internallyManaged" | "title"
  >,
  sections: ProjectRequirementSection[],
) {
  const projectType = resolveProjectTypeCategory(row);
  const projectTypeIndex = Number.parseInt(projectType.code, 10) - 1;
  const hasProjectTypeIndex =
    Number.isInteger(projectTypeIndex) &&
    projectTypeIndex >= 0 &&
    projectTypeIndex < projectTypeCategories.length;

  return sections.flatMap((section) =>
    section.items.flatMap((requirement) => {
      const isApplicable = hasProjectTypeIndex
        ? requirement.appliesTo[projectTypeIndex] === "required"
        : requirement.appliesTo.includes("required");
      return isApplicable ? [requirement.id] : [];
    }),
  );
}

function countRequirementDone(
  row: ChecklistWorkspaceRow,
  sections: ProjectRequirementSection[],
) {
  const entries = parseRequirementEntries(
    row.projectRequirementChecklist?.entries,
    sections,
  );
  return getApplicableRequirementKeys(row, sections).filter(
    (key) => entries[key],
  ).length;
}

function countRequirementTotal(
  row: ChecklistWorkspaceRow,
  sections: ProjectRequirementSection[],
) {
  return getApplicableRequirementKeys(row, sections).length;
}

function countLiquidationDone(row: ChecklistWorkspaceRow) {
  return LIQUIDATION_FIELDS.filter((field) =>
    Boolean(row.liquidationDocChecklist?.[field]),
  ).length;
}

function countDonationDone(row: ChecklistWorkspaceRow) {
  return DONATION_FIELDS.filter(
    (field) => row.donationRegistry?.[field] === "SUBMITTED",
  ).length;
}

function matchesCompletionFilter(
  done: number,
  total: number,
  filter: string | null | undefined,
) {
  if (!filter || filter === "all") return true;
  if (filter === "complete") return done === total;
  if (filter === "partial") return done > 0 && done < total;
  if (filter === "none") return done === 0;
  return true;
}

function buildTypeFilter(
  type: string | null | undefined,
): Prisma.ProjectWhereInput | null {
  if (!type || type === "all") return null;

  const category = projectTypeCategories.find((item) => item.code === type);
  if (!category) return null;

  const lowerLabel = category.label.toLowerCase();
  const inferenceTerms =
    type === "3"
      ? ["im region", "regional", "region"]
      : type === "2"
        ? ["im province", "provincial", "province"]
        : ["community", "component"];

  return {
    OR: [
      { projectType: { contains: type, mode: "insensitive" } },
      { projectType: { contains: category.label, mode: "insensitive" } },
      { internallyManaged: { contains: lowerLabel, mode: "insensitive" } },
      { title: { contains: lowerLabel, mode: "insensitive" } },
      ...inferenceTerms.flatMap((term) => [
        { internallyManaged: { contains: term, mode: "insensitive" as const } },
        { title: { contains: term, mode: "insensitive" as const } },
      ]),
    ],
  };
}

function buildWhere(
  options: ChecklistWorkspaceQuery,
): Prisma.ProjectWhereInput {
  const filters: Prisma.ProjectWhereInput[] = [
    {
      deleted: false,
      ...getProjectVisibilityFilter(options.user),
    } as Prisma.ProjectWhereInput,
  ];

  if (options.province && options.province !== "all") {
    filters.push({ province: options.province });
  }

  if (options.year && options.year !== "all") {
    const year = Number.parseInt(options.year, 10);
    if (!Number.isNaN(year)) filters.push({ year });
  }

  const typeFilter = buildTypeFilter(options.type);
  if (typeFilter) filters.push(typeFilter);

  const search = options.search?.trim();
  if (search) {
    filters.push({
      OR: [
        { cestCode: { contains: search, mode: "insensitive" } },
        { title: { contains: search, mode: "insensitive" } },
        { fundSource: { contains: search, mode: "insensitive" } },
        { province: { contains: search, mode: "insensitive" } },
        { internallyManaged: { contains: search, mode: "insensitive" } },
        { projectType: { contains: search, mode: "insensitive" } },
        {
          projectRequirementChecklist: {
            is: { remarks: { contains: search, mode: "insensitive" } },
          },
        },
        {
          liquidationDocChecklist: {
            is: { remarks: { contains: search, mode: "insensitive" } },
          },
        },
        {
          donationRegistry: {
            is: { remarks: { contains: search, mode: "insensitive" } },
          },
        },
      ],
    });
  }

  return filters.length === 1 ? filters[0] : { AND: filters };
}

function buildOrderBy(
  sortKey: string,
  sortDirection: SortDirection,
): Prisma.ProjectOrderByWithRelationInput[] {
  const direction = sortDirection === "asc" ? "asc" : "desc";

  switch (sortKey) {
    case "title":
      return [{ title: direction }, { cestCode: "asc" }];
    case "province":
      return [{ province: direction }, { cestCode: "asc" }];
    case "year":
      return [{ year: direction }, { cestCode: "asc" }];
    case "amount":
      return [{ dostFunding: direction }, { cestCode: "asc" }];
    case "type":
      return [{ projectType: direction }, { cestCode: "asc" }];
    case "cestCode":
    default:
      return [{ cestCode: direction }];
  }
}

const projectSelect = {
  id: true,
  cestCode: true,
  title: true,
  year: true,
  province: true,
  implementingAgency: true,
  fundSource: true,
  amountDisbursed: true,
  amountLiquidated: true,
  internallyManaged: true,
  projectType: true,
  dostFunding: true,
  counterpartFunding: true,
  totalFunding: true,
  utilizationRate: true,
  dateOfFundRelease: true,
  checkLddapNo: true,
  extensionRealignment: true,
  semestralDeadline: true,
  firstSemestralDeadline: true,
  secondSemestralDeadline: true,
  semestralReportingDeadline: true,
  firstSemestralReport: true,
  secondSemestralReport: true,
  liquidationDueDate: true,
  liquidationStatus: true,
  donationStatus: true,
  liquidationDocChecklist: {
    select: {
      id: true,
      afr: true,
      terminalReports: true,
      par: true,
      lep: true,
      personnelList: true,
      rci: true,
      rd: true,
      copyOfOr: true,
      jev: true,
      insuranceWarranty: true,
      scheduleAP: true,
      reportIncome: true,
      certCompletion: true,
      form14: true,
      acctAfr: true,
      acctLep: true,
      status: true,
      remarks: true,
      forDonation: true,
    },
  },
  donationRegistry: {
    select: {
      id: true,
      letterRequest: true,
      endorsement: true,
      equipmentList: true,
      par: true,
      tafr: true,
      ptr: true,
      itr: true,
      remarks: true,
    },
  },
  projectRequirementChecklist: {
    select: {
      id: true,
      entries: true,
      remarks: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.ProjectSelect;

function serializeProject(
  project: Prisma.ProjectGetPayload<{ select: typeof projectSelect }>,
  projectRequirementSections: ProjectRequirementSection[],
  giaEvaluationSignatories: GiaRpmoEvaluationSignatories,
): ChecklistWorkspaceRow {
  const defaultEvaluationForm = applyGiaRpmoEvaluationSignatories(
    createDefaultGiaRpmoEvaluationForm({
      extensionRealignment: project.extensionRealignment,
      utilizationRate: project.utilizationRate,
      amountLiquidated: project.amountLiquidated,
      dostFunding: project.dostFunding,
    }),
    giaEvaluationSignatories,
  );
  const parsedRemarks = parseProjectRequirementRemarksEnvelope(
    project.projectRequirementChecklist?.remarks,
    defaultEvaluationForm,
  );

  const defaultLiquidationLetter = createDefaultLiquidationDocumentLetterForm({
    implementingAgency: project.implementingAgency,
  });
  const parsedLiquidationRemarks = parseLiquidationDocumentRemarksEnvelope(
    project.liquidationDocChecklist?.remarks,
    defaultLiquidationLetter,
  );

  return {
    ...project,
    amountDisbursed: project.amountDisbursed ?? null,
    amountLiquidated: project.amountLiquidated ?? null,
    dostFunding: project.dostFunding ?? null,
    counterpartFunding: project.counterpartFunding ?? null,
    totalFunding: project.totalFunding ?? null,
    utilizationRate: project.utilizationRate ?? null,
    dateOfFundRelease: toIso(project.dateOfFundRelease),
    semestralDeadline: toIso(project.semestralDeadline),
    semestralReportingDeadline: toIso(project.semestralReportingDeadline),
    liquidationDueDate: toIso(project.liquidationDueDate),
    liquidationDocChecklist: project.liquidationDocChecklist
      ? {
          ...project.liquidationDocChecklist,
          remarks: parsedLiquidationRemarks.notes,
          letter: parsedLiquidationRemarks.letter,
        }
      : null,
    projectRequirementChecklist: project.projectRequirementChecklist
      ? {
          ...project.projectRequirementChecklist,
          remarks: parsedRemarks.notes,
          evaluationForm: applyGiaRpmoEvaluationSignatories(
            parsedRemarks.evaluationForm,
            giaEvaluationSignatories,
          ),
          updatedAt: toIso(project.projectRequirementChecklist.updatedAt),
        }
      : {
          id: "",
          entries: "{}",
          remarks: "",
          evaluationForm: defaultEvaluationForm,
          updatedAt: null,
        },
  };
}

function applyCompletionFilters(
  rows: ChecklistWorkspaceRow[],
  options: ChecklistWorkspaceQuery,
) {
  return rows.filter((row) => {
    const requirementsDone = countRequirementDone(
      row,
      options.projectRequirementSections,
    );
    const requirementsTotal = countRequirementTotal(
      row,
      options.projectRequirementSections,
    );
    const liquidationDone = countLiquidationDone(row);
    const donationDone = countDonationDone(row);

    return (
      matchesCompletionFilter(
        requirementsDone,
        requirementsTotal,
        options.requirements,
      ) &&
      matchesCompletionFilter(
        liquidationDone,
        LIQUIDATION_FIELDS.length,
        options.liquidation,
      ) &&
      matchesCompletionFilter(
        donationDone,
        DONATION_FIELDS.length,
        options.donation,
      )
    );
  });
}

function hasCompletionFilters(options: ChecklistWorkspaceQuery) {
  return [options.requirements, options.liquidation, options.donation].some(
    (value) => value && value !== "all",
  );
}

function compareText(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function sortRows(
  rows: ChecklistWorkspaceRow[],
  sortKey: string,
  sortDirection: SortDirection,
) {
  const direction = sortDirection === "asc" ? 1 : -1;

  return [...rows].sort((a, b) => {
    switch (sortKey) {
      case "title":
        return compareText(a.title, b.title) * direction;
      case "province":
        return compareText(a.province, b.province) * direction;
      case "year":
        return ((a.year ?? 0) - (b.year ?? 0)) * direction;
      case "type":
        return (
          compareText(
            resolveProjectTypeCategory(a).label,
            resolveProjectTypeCategory(b).label,
          ) * direction
        );
      case "amount":
        return ((a.dostFunding ?? 0) - (b.dostFunding ?? 0)) * direction;
      case "cestCode":
      default:
        return compareText(a.cestCode, b.cestCode) * direction;
    }
  });
}

export async function getChecklistWorkspacePageData(
  options: ChecklistWorkspaceQuery,
) {
  const page = Math.max(1, options.page || 1);
  const pageSize = Math.min(100, Math.max(10, options.pageSize || 10));
  const sortKey = options.sortKey || "cestCode";
  const sortDirection: SortDirection =
    options.sortDirection === "asc" ? "asc" : "desc";
  const where = buildWhere(options);
  const useComputedFiltering = hasCompletionFilters(options);

  const yearsWhere: Prisma.ProjectWhereInput = {
    deleted: false,
    ...getProjectVisibilityFilter(options.user),
    ...(options.province && options.province !== "all"
      ? { province: options.province }
      : {}),
  } as Prisma.ProjectWhereInput;

  const yearRowsPromise = prisma.project.groupBy({
    by: ["year"],
    where: yearsWhere,
    _count: { year: true },
    orderBy: { year: "desc" },
  });

  if (useComputedFiltering) {
    const [projects, yearRows] = await Promise.all([
      prisma.project.findMany({
        where,
        select: projectSelect,
        orderBy: buildOrderBy(sortKey, sortDirection),
      }),
      yearRowsPromise,
    ]);
    const filteredRows = sortRows(
      applyCompletionFilters(
        projects.map((project) =>
          serializeProject(
            project,
            options.projectRequirementSections,
            options.giaEvaluationSignatories,
          ),
        ),
        options,
      ),
      sortKey,
      sortDirection,
    );
    const total = filteredRows.length;

    return {
      rows: filteredRows.slice((page - 1) * pageSize, page * pageSize),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      availableYears: yearRows
        .map((entry) => entry.year)
        .filter((value): value is number => value !== null),
    };
  }

  const [projects, total, yearRows] = await Promise.all([
    prisma.project.findMany({
      where,
      select: projectSelect,
      orderBy: buildOrderBy(sortKey, sortDirection),
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.project.count({ where }),
    yearRowsPromise,
  ]);

  return {
    rows: projects.map((project) =>
      serializeProject(
        project,
        options.projectRequirementSections,
        options.giaEvaluationSignatories,
      ),
    ),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    availableYears: yearRows
      .map((entry) => entry.year)
      .filter((value): value is number => value !== null),
  };
}
