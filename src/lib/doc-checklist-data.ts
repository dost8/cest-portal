import { dbCache } from "@/lib/db-cache";
import {
  createDefaultLiquidationDocumentLetterForm,
  parseLiquidationDocumentRemarksEnvelope,
} from "@/lib/liquidation-document-letter";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export const DOC_CHECKLIST_FIELDS = [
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
] as const;

type SortOrder = "asc" | "desc";

interface OverviewQueryOptions {
  scopedProvince?: string | null;
  province?: string | null;
  year?: number | null;
  status?: string | null;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: SortOrder;
}

const DOC_CHECKLIST_TTL = 60 * 1000;

const serializeChecklistItem = (item: {
  id: string;
  projectId: string | null;
  seqNo: number | null;
  dateReleased: Date | null;
  implementationStart: Date | null;
  implementationEnd: string | null;
  afr: boolean;
  terminalReports: boolean;
  par: boolean;
  lep: boolean;
  personnelList: boolean;
  rci: boolean;
  rd: boolean;
  copyOfOr: boolean;
  jev: boolean;
  insuranceWarranty: boolean;
  scheduleAP: boolean;
  reportIncome: boolean;
  certCompletion: boolean;
  form14: boolean;
  status: string;
  remarks: string | null;
  forDonation: string | null;
  acctAfr: boolean;
  acctLep: boolean;
  project: {
    id: string;
    cestCode: string;
    title: string;
    province: string;
    year: number | null;
    dostFunding: number | null;
  } | null;
  documents?: {
    id: string;
    originalName: string;
    fileSize: number;
    mimeType: string;
    documentType: string | null;
    uploadedByName: string;
    createdAt: Date;
    filePath: string;
  }[];
}) => {
  const parsedRemarks = parseLiquidationDocumentRemarksEnvelope(
    item.remarks,
    createDefaultLiquidationDocumentLetterForm(),
  );

  return {
    ...item,
    remarks: parsedRemarks.notes,
    dateReleased: item.dateReleased?.toISOString() || null,
    implementationStart: item.implementationStart?.toISOString() || null,
    project: item.project
      ? {
          ...item.project,
          dostFunding:
            item.project.dostFunding === null
              ? null
              : Number(item.project.dostFunding),
        }
      : null,
    documents: (item.documents || []).map((doc) => ({
      ...doc,
      filePath: `/api/doc-checklist/documents/${encodeURIComponent(doc.id)}`,
      createdAt: doc.createdAt?.toISOString() || null,
    })),
  };
};

const buildProjectScope = ({
  scopedProvince,
  province,
  year,
}: Pick<OverviewQueryOptions, "scopedProvince" | "province" | "year">) => {
  const appliedProvince =
    scopedProvince || (province && province !== "all" ? province : null);

  const projectScope: Prisma.ProjectWhereInput = {
    deleted: false,
    ...(appliedProvince ? { province: appliedProvince } : {}),
    ...(year !== null && year !== undefined ? { year } : {}),
  };

  return {
    appliedProvince,
    projectScope,
  };
};

const buildOverviewWhere = (options: OverviewQueryOptions) => {
  const { appliedProvince, projectScope } = buildProjectScope(options);
  const search = options.search?.trim() || "";
  const filters: Prisma.LiquidationDocChecklistWhereInput[] = [
    { project: { is: projectScope } },
  ];

  if (options.status && options.status !== "all") {
    filters.push({ status: options.status });
  }

  if (search) {
    filters.push({
      OR: [
        { remarks: { contains: search, mode: "insensitive" } },
        { forDonation: { contains: search, mode: "insensitive" } },
        {
          project: { is: { title: { contains: search, mode: "insensitive" } } },
        },
        {
          project: {
            is: { cestCode: { contains: search, mode: "insensitive" } },
          },
        },
        {
          project: {
            is: { province: { contains: search, mode: "insensitive" } },
          },
        },
      ],
    });
  }

  return {
    appliedProvince,
    filteredWhere:
      filters.length === 1
        ? filters[0]
        : ({ AND: filters } satisfies Prisma.LiquidationDocChecklistWhereInput),
    yearsWhere: {
      deleted: false,
      ...(appliedProvince ? { province: appliedProvince } : {}),
    } satisfies Prisma.ProjectWhereInput,
  };
};

const buildOrderBy = (
  sortBy: string,
  sortOrder: Prisma.SortOrder,
): Prisma.LiquidationDocChecklistOrderByWithRelationInput[] => {
  switch (sortBy) {
    case "province":
      return [{ project: { province: sortOrder } }, { seqNo: "asc" }];
    case "projectTitle":
      return [{ project: { title: sortOrder } }, { seqNo: "asc" }];
    case "year":
      return [{ project: { year: sortOrder } }, { seqNo: "asc" }];
    case "amount":
      return [{ project: { dostFunding: sortOrder } }, { seqNo: "asc" }];
    case "status":
      return [{ status: sortOrder }, { seqNo: "asc" }];
    case "seqNo":
    default:
      return [{ seqNo: sortOrder }, { createdAt: "asc" }];
  }
};

export async function getDocChecklistOverviewData(
  options: OverviewQueryOptions,
) {
  const page = Math.max(1, options.page || 1);
  const limit = Math.min(100, Math.max(1, options.limit || 25));
  const sortBy = options.sortBy || "seqNo";
  const sortOrder: Prisma.SortOrder =
    options.sortOrder === "desc" ? "desc" : "asc";
  const year =
    typeof options.year === "number" && !Number.isNaN(options.year)
      ? options.year
      : null;

  const { appliedProvince, filteredWhere, yearsWhere } = buildOverviewWhere({
    ...options,
    year,
  });

  const cacheKey = `docChecklist:page:${JSON.stringify({
    appliedProvince,
    year,
    status: options.status || null,
    search: options.search || "",
    page,
    limit,
    sortBy,
    sortOrder,
  })}`;

  return dbCache.get(
    cacheKey,
    async () => {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const docFieldCountPromises = DOC_CHECKLIST_FIELDS.map((field) =>
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { [field]: true }],
          },
        }),
      );

      const [
        items,
        total,
        completeItems,
        pendingItems,
        liquidatedItems,
        overdueCount,
        acctAfrCount,
        acctLepCount,
        yearRows,
        ...docFieldCounts
      ] = await Promise.all([
        prisma.liquidationDocChecklist.findMany({
          where: filteredWhere,
          include: {
            project: {
              select: {
                id: true,
                cestCode: true,
                title: true,
                province: true,
                year: true,
                dostFunding: true,
              },
            },
            documents: {
              select: {
                id: true,
                originalName: true,
                fileSize: true,
                mimeType: true,
                documentType: true,
                uploadedByName: true,
                createdAt: true,
                filePath: true,
              },
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: buildOrderBy(sortBy, sortOrder),
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.liquidationDocChecklist.count({ where: filteredWhere }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { status: "COMPLETE" }],
          },
        }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { status: "PENDING" }],
          },
        }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { status: "LIQUIDATED" }],
          },
        }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [
              filteredWhere,
              {
                implementationStart: {
                  lt: sixMonthsAgo,
                },
                status: {
                  not: "COMPLETE",
                },
              },
            ],
          },
        }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { acctAfr: true }],
          },
        }),
        prisma.liquidationDocChecklist.count({
          where: {
            AND: [filteredWhere, { acctLep: true }],
          },
        }),
        prisma.project.groupBy({
          by: ["year"],
          where: yearsWhere,
          _count: { year: true },
          orderBy: { year: "desc" },
        }),
        ...docFieldCountPromises,
      ]);

      const totalChecklistDocs = docFieldCounts.reduce(
        (sum, count) => sum + Number(count || 0),
        0,
      );

      return {
        items: items.map(serializeChecklistItem),
        pagination: {
          page,
          limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / limit),
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
        stats: {
          totalItems: total,
          completeItems,
          pendingItems,
          liquidatedItems,
          avgDocs: total > 0 ? Math.round(totalChecklistDocs / total) : 0,
          completionRate:
            total > 0
              ? Math.round(
                  ((totalChecklistDocs + acctAfrCount + acctLepCount) /
                    (total * (DOC_CHECKLIST_FIELDS.length + 2))) *
                    100,
                )
              : 0,
          overdueCount,
          fieldCompletion: DOC_CHECKLIST_FIELDS.map((field, index) => {
            const submitted = Number(docFieldCounts[index] || 0);
            return {
              field,
              submitted,
              percentage: total > 0 ? Math.round((submitted / total) * 100) : 0,
            };
          }),
        },
        availableYears: yearRows
          .map((entry) => entry.year)
          .filter((value): value is number => value !== null),
      };
    },
    DOC_CHECKLIST_TTL,
  );
}

export async function getDocChecklistOptions(scopedProvince?: string | null) {
  const cacheKey = `docChecklist:options:${scopedProvince || "all"}`;

  return dbCache.get(
    cacheKey,
    async () => {
      return prisma.liquidationDocChecklist.findMany({
        where: {
          project: {
            is: {
              deleted: false,
              ...(scopedProvince ? { province: scopedProvince } : {}),
            },
          },
        },
        select: {
          id: true,
          projectId: true,
          project: {
            select: {
              id: true,
              cestCode: true,
              title: true,
              province: true,
              year: true,
              dostFunding: true,
            },
          },
        },
        orderBy: {
          project: {
            cestCode: "asc",
          },
        },
      });
    },
    DOC_CHECKLIST_TTL,
  );
}

export async function getDocChecklistDocumentEntries(
  scopedProvince?: string | null,
) {
  const cacheKey = `docChecklist:documents:${scopedProvince || "all"}`;

  return dbCache.get(
    cacheKey,
    async () => {
      const items = await prisma.liquidationDocChecklist.findMany({
        where: {
          project: {
            is: {
              deleted: false,
              ...(scopedProvince ? { province: scopedProvince } : {}),
            },
          },
        },
        include: {
          project: {
            select: {
              id: true,
              cestCode: true,
              title: true,
              province: true,
              year: true,
              dostFunding: true,
            },
          },
          documents: {
            select: {
              id: true,
              originalName: true,
              fileSize: true,
              mimeType: true,
              documentType: true,
              uploadedByName: true,
              createdAt: true,
              filePath: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: {
          project: {
            cestCode: "asc",
          },
        },
      });

      return items.map(serializeChecklistItem);
    },
    DOC_CHECKLIST_TTL,
  );
}
