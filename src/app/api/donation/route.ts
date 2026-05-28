import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import {
  dbCache,
  invalidateDonationCache,
  invalidateProjectCache,
} from "@/lib/db-cache";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { canAccessProvince, getScopedProvince } from "@/lib/permissions";
import { deleteStoredFile } from "@/lib/supabase";
import {
  logSensitiveMutation,
  noStoreMutationJson,
  requireRecentMutationSession,
} from "@/lib/mutation-security";
import { sanitizeString } from "@/lib/sanitize";

const DONATION_DOC_FIELDS = [
  "letterRequest",
  "endorsement",
  "equipmentList",
  "par",
  "tafr",
  "ptr",
  "itr",
] as const;

const DOC_URL_FIELDS: Record<(typeof DONATION_DOC_FIELDS)[number], string> = {
  letterRequest: "letterRequestUrl",
  endorsement: "endorsementUrl",
  equipmentList: "equipmentListUrl",
  par: "parUrl",
  tafr: "tafrUrl",
  ptr: "ptrUrl",
  itr: "itrUrl",
};

const DONATION_PAGE_TTL = 60 * 1000;
const DONATION_DOC_STATUS_VALUES = new Set(["SUBMITTED", "NOT_SUBMITTED"]);

const isDonationDocField = (
  value: string | null,
): value is (typeof DONATION_DOC_FIELDS)[number] =>
  Boolean(
    value &&
      DONATION_DOC_FIELDS.includes(
        value as (typeof DONATION_DOC_FIELDS)[number],
      ),
  );

const getCompletionScore = (
  entry: Record<(typeof DONATION_DOC_FIELDS)[number], string | null>,
) => DONATION_DOC_FIELDS.filter((field) => entry[field] === "SUBMITTED").length;

const getCompleteWhere = (): Prisma.DonationRegistryWhereInput => ({
  AND: DONATION_DOC_FIELDS.map((field) => ({ [field]: "SUBMITTED" })),
});

const getNoneWhere = (): Prisma.DonationRegistryWhereInput => ({
  AND: DONATION_DOC_FIELDS.map((field) => ({ [field]: { not: "SUBMITTED" } })),
});

const buildOrderBy = (
  sortBy: string,
  sortOrder: Prisma.SortOrder,
): Prisma.DonationRegistryOrderByWithRelationInput[] => {
  switch (sortBy) {
    case "cestCode":
      return [{ project: { cestCode: sortOrder } }, { seqNo: "asc" }];
    case "title":
      return [{ project: { title: sortOrder } }, { seqNo: "asc" }];
    case "province":
      return [{ province: sortOrder }, { seqNo: "asc" }];
    case "score":
      return [{ seqNo: "asc" }];
    case "seqNo":
    default:
      return [{ seqNo: sortOrder }, { createdAt: "asc" }];
  }
};

function getDonationStatusFromEntry(entry: Record<string, unknown>) {
  const submittedCount = DONATION_DOC_FIELDS.filter(
    (field) => entry[field] === "SUBMITTED",
  ).length;
  if (submittedCount === DONATION_DOC_FIELDS.length) return "DONATED";
  return "FOR_DONATION";
}

async function syncProjectDonationStatus(projectId: string) {
  const entry = await prisma.donationRegistry.findUnique({
    where: { projectId },
    select: Object.fromEntries(
      DONATION_DOC_FIELDS.map((field) => [field, true]),
    ) as any,
  });

  await prisma.project.update({
    where: { id: projectId },
    data: {
      donationStatus: entry
        ? getDonationStatusFromEntry(entry as Record<string, unknown>)
        : "NOT_APPLICABLE",
    },
  });
}

async function cleanupDonationFiles(entry: Record<string, unknown>) {
  await Promise.all(
    Object.values(DOC_URL_FIELDS).map(async (urlField) => {
      await deleteStoredFile(entry[urlField] as string | null | undefined);
    }),
  );
}

function normalizeDonationDocStatus(
  value: unknown,
  fallback = "NOT_SUBMITTED",
) {
  if (value === true) return "SUBMITTED";
  if (value === false || value == null || value === "") return fallback;

  const status = sanitizeString(String(value), 40)
    .toUpperCase()
    .replace(/\s+/g, "_");
  if (!DONATION_DOC_STATUS_VALUES.has(status)) {
    throw new Error("Invalid donation document status");
  }
  return status;
}

function parseSeqNo(value: unknown) {
  if (value == null || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("seqNo must be a positive integer");
  }
  return parsed;
}

function buildDonationDownloadUrl(
  id: string,
  field: (typeof DONATION_DOC_FIELDS)[number],
) {
  return `/api/donation/download?id=${encodeURIComponent(id)}&field=${encodeURIComponent(field)}`;
}

function withSecureDonationDownloadUrls<T extends { id: string }>(item: T) {
  const next = { ...item } as Record<string, unknown>;

  for (const field of DONATION_DOC_FIELDS) {
    const urlField = DOC_URL_FIELDS[field];
    if (next[urlField]) {
      next[urlField] = buildDonationDownloadUrl(item.id, field);
    }
  }

  return next as T;
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session || !session.user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.DONATION_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const province = searchParams.get("province");
  const search = searchParams.get("search")?.trim() || "";
  const filterStatus = searchParams.get("status") || "all";
  const filterDocumentType = searchParams.get("documentType");
  const sortBy = searchParams.get("sortBy") || "seqNo";
  const sortOrder: Prisma.SortOrder =
    searchParams.get("sortOrder") === "desc" ? "desc" : "asc";
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") || "10", 10);
  const page = Number.isNaN(rawPage) ? 1 : Math.max(1, rawPage);
  const limit = Number.isNaN(rawLimit)
    ? 25
    : Math.min(100, Math.max(1, rawLimit));
  const skip = (page - 1) * limit;

  const scopedProvince = getScopedProvince(session.user as any);
  const appliedProvince =
    scopedProvince || (province && province !== "all" ? province : null);

  if (
    scopedProvince &&
    province &&
    province !== "all" &&
    province !== scopedProvince
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const filters: Prisma.DonationRegistryWhereInput[] = [];
  if (appliedProvince) {
    filters.push({ province: appliedProvince });
  }
  if (search) {
    filters.push({
      OR: [
        { project: { cestCode: { contains: search, mode: "insensitive" } } },
        { project: { title: { contains: search, mode: "insensitive" } } },
        { remarks: { contains: search, mode: "insensitive" } },
        ...DONATION_DOC_FIELDS.map((field) => ({
          [field]: { contains: search, mode: "insensitive" },
        })),
      ],
    });
  }
  if (isDonationDocField(filterDocumentType)) {
    filters.push({ [filterDocumentType]: "SUBMITTED" });
  }
  if (filterStatus === "complete") {
    filters.push(getCompleteWhere());
  } else if (filterStatus === "none") {
    filters.push(getNoneWhere());
  } else if (filterStatus === "partial") {
    filters.push({
      AND: [
        { OR: DONATION_DOC_FIELDS.map((field) => ({ [field]: "SUBMITTED" })) },
        { NOT: getCompleteWhere() },
      ],
    });
  }

  const filteredWhere: Prisma.DonationRegistryWhereInput =
    filters.length === 0
      ? {}
      : filters.length === 1
        ? filters[0]
        : { AND: filters };
  const scopeWhere: Prisma.DonationRegistryWhereInput = appliedProvince
    ? { province: appliedProvince }
    : {};

  const cacheKey = `donations:page:${JSON.stringify({
    appliedProvince,
    search,
    filterStatus,
    filterDocumentType: isDonationDocField(filterDocumentType)
      ? filterDocumentType
      : null,
    sortBy,
    sortOrder,
    page,
    limit,
  })}`;

  const data = await dbCache.get(
    cacheKey,
    async () => {
      const completeWhere: Prisma.DonationRegistryWhereInput = {
        AND: [filteredWhere, getCompleteWhere()],
      };
      const noneWhere: Prisma.DonationRegistryWhereInput = {
        AND: [filteredWhere, getNoneWhere()],
      };

      const baseSelect = {
        id: true,
        projectId: true,
        seqNo: true,
        province: true,
        letterRequest: true,
        letterRequestUrl: true,
        endorsement: true,
        endorsementUrl: true,
        equipmentList: true,
        equipmentListUrl: true,
        par: true,
        parUrl: true,
        tafr: true,
        tafrUrl: true,
        ptr: true,
        ptrUrl: true,
        itr: true,
        itrUrl: true,
        remarks: true,
        createdAt: true,
        project: {
          select: { id: true, cestCode: true, title: true },
        },
      } satisfies Prisma.DonationRegistrySelect;

      const [
        pagedItems,
        total,
        fullyComplete,
        noneComplete,
        provinceTotals,
        provinceCompleted,
        registeredRows,
        ...documentCounts
      ] = await Promise.all([
        sortBy === "score"
          ? prisma.donationRegistry.findMany({
              where: filteredWhere,
              select: baseSelect,
            })
          : prisma.donationRegistry.findMany({
              where: filteredWhere,
              select: baseSelect,
              orderBy: buildOrderBy(sortBy, sortOrder),
              skip,
              take: limit,
            }),
        prisma.donationRegistry.count({ where: filteredWhere }),
        prisma.donationRegistry.count({ where: completeWhere }),
        prisma.donationRegistry.count({ where: noneWhere }),
        prisma.donationRegistry.groupBy({
          by: ["province"],
          where: filteredWhere,
          _count: { province: true },
        }),
        prisma.donationRegistry.groupBy({
          by: ["province"],
          where: completeWhere,
          _count: { province: true },
        }),
        prisma.donationRegistry.findMany({
          where: scopeWhere,
          select: { projectId: true },
        }),
        ...DONATION_DOC_FIELDS.map((field) =>
          prisma.donationRegistry.count({
            where: {
              AND: [filteredWhere, { [field]: "SUBMITTED" }],
            },
          }),
        ),
      ]);

      const items =
        sortBy === "score"
          ? [...pagedItems]
              .sort((a, b) => {
                const direction = sortOrder === "asc" ? 1 : -1;
                const scoreDelta =
                  getCompletionScore(a) - getCompletionScore(b);
                if (scoreDelta !== 0) {
                  return scoreDelta * direction;
                }
                return ((a.seqNo || 0) - (b.seqNo || 0)) * direction;
              })
              .slice(skip, skip + limit)
          : pagedItems;

      const completedByProvince = new Map(
        provinceCompleted.map((row) => [row.province, row._count.province]),
      );
      const provinceStats = provinceTotals
        .map((row) => {
          const completed = completedByProvince.get(row.province) || 0;
          return {
            province: row.province,
            total: row._count.province,
            completed,
            percentage:
              row._count.province > 0
                ? Math.round((completed / row._count.province) * 100)
                : 0,
          };
        })
        .sort((a, b) => b.completed - a.completed);

      const documentTypeStats = DONATION_DOC_FIELDS.map((field, index) => {
        const submitted = Number(documentCounts[index] || 0);
        return {
          field,
          submitted,
          percentage: total > 0 ? Math.round((submitted / total) * 100) : 0,
        };
      });

      const totalSubmittedDocuments = documentTypeStats.reduce(
        (sum, item) => sum + item.submitted,
        0,
      );
      const partiallyComplete = Math.max(
        total - fullyComplete - noneComplete,
        0,
      );

      return {
        items: items.map(withSecureDonationDownloadUrls),
        pagination: {
          page,
          limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / limit),
          hasNext: page * limit < total,
          hasPrev: page > 1,
        },
        stats: {
          total,
          fullyComplete,
          partiallyComplete,
          noneComplete,
          avgCompletion:
            total > 0
              ? Math.round(
                  (totalSubmittedDocuments /
                    (total * DONATION_DOC_FIELDS.length)) *
                    100,
                )
              : 0,
          provinceStats,
          documentTypeStats,
        },
        registeredProjectIds: registeredRows.map((row) => row.projectId),
      };
    },
    DONATION_PAGE_TTL,
  );

  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.DONATION_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing donation records.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();

  if (!body.projectId)
    return noStoreMutationJson(
      { error: "Project ID required" },
      { status: 400 },
    );
  const project = await prisma.project.findUnique({
    where: { id: body.projectId, deleted: false },
  });
  if (!project)
    return noStoreMutationJson({ error: "Project not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, project.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage entries outside your province" },
      { status: 403 },
    );
  }

  let payload: {
    letterRequest: string;
    endorsement: string;
    equipmentList: string;
    par: string;
    tafr: string;
    ptr: string;
    itr: string;
    remarks: string | null;
  };
  let requestedSeqNo: number | undefined;
  try {
    payload = {
      letterRequest: normalizeDonationDocStatus(body.letterRequest),
      endorsement: normalizeDonationDocStatus(body.endorsement),
      equipmentList: normalizeDonationDocStatus(body.equipmentList),
      par: normalizeDonationDocStatus(body.par),
      tafr: normalizeDonationDocStatus(body.tafr),
      ptr: normalizeDonationDocStatus(body.ptr),
      itr: normalizeDonationDocStatus(body.itr),
      remarks: sanitizeString(String(body.remarks ?? ""), 1000) || null,
    };
    requestedSeqNo = parseSeqNo(body.seqNo);
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error ? error.message : "Invalid donation payload",
      },
      { status: 400 },
    );
  }

  const nextSeqNo =
    requestedSeqNo ||
    ((await prisma.donationRegistry.aggregate({ _max: { seqNo: true } }))._max
      .seqNo || 0) + 1;

  const item = await prisma.donationRegistry.create({
    data: {
      projectId: body.projectId,
      seqNo: nextSeqNo,
      province: project.province,
      ...payload,
    },
  });

  await syncProjectDonationStatus(body.projectId);
  invalidateDonationCache();
  invalidateProjectCache(body.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "DONATION_REGISTRY_CREATE",
    "donation-registry",
    item.id,
    {
      projectId: item.projectId,
      province: item.province,
    },
  );
  return noStoreMutationJson(item, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.DONATION_MANAGE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before changing donation records.",
  );
  if (recentSessionError) return recentSessionError;

  const body = await req.json();
  const { id } = body;

  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.donationRegistry.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson({ error: "Entry not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existing.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage entries outside your province" },
      { status: 403 },
    );
  }

  const allowedUpdateFields = new Set<string>([
    ...DONATION_DOC_FIELDS,
    "remarks",
    "seqNo",
  ]);
  let data: Record<string, unknown>;
  try {
    data = Object.fromEntries(
      Object.entries(body)
        .filter(([key]) => key !== "id" && allowedUpdateFields.has(key))
        .map(([key, value]) => {
          const docField = DONATION_DOC_FIELDS.find((field) => field === key);
          if (docField)
            return [
              key,
              normalizeDonationDocStatus(
                value,
                existing[docField] || "NOT_SUBMITTED",
              ),
            ] as const;
          if (key === "remarks")
            return [
              key,
              sanitizeString(String(value ?? ""), 1000) || null,
            ] as const;
          if (key === "seqNo") return [key, parseSeqNo(value)] as const;
          return [key, value] as const;
        }),
    );
  } catch (error) {
    return noStoreMutationJson(
      {
        error:
          error instanceof Error ? error.message : "Invalid donation payload",
      },
      { status: 400 },
    );
  }

  for (const docField of DONATION_DOC_FIELDS) {
    if (data[docField] && data[docField] !== "SUBMITTED") {
      await deleteStoredFile(
        existing[DOC_URL_FIELDS[docField] as keyof typeof existing] as
          | string
          | null
          | undefined,
      );
      data[DOC_URL_FIELDS[docField]] = null;
    }
  }

  const item = await prisma.donationRegistry.update({
    where: { id },
    data,
  });

  await syncProjectDonationStatus(existing.projectId);
  invalidateDonationCache();
  invalidateProjectCache(existing.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "DONATION_REGISTRY_UPDATE",
    "donation-registry",
    item.id,
    {
      projectId: item.projectId,
      province: item.province,
    },
  );
  return noStoreMutationJson(item);
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session || !session.user)
    return noStoreMutationJson({ error: "Unauthorized" }, { status: 401 });

  if (!hasPermission(session.user as any, Permissions.DONATION_DELETE)) {
    return noStoreMutationJson({ error: "Forbidden" }, { status: 403 });
  }
  const recentSessionError = await requireRecentMutationSession(
    req,
    session as any,
    "Please sign in again before deleting donation records.",
  );
  if (recentSessionError) return recentSessionError;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id)
    return noStoreMutationJson({ error: "ID required" }, { status: 400 });

  const existing = await prisma.donationRegistry.findUnique({ where: { id } });
  if (!existing)
    return noStoreMutationJson({ error: "Entry not found" }, { status: 404 });
  if (!canAccessProvince(session.user as any, existing.province)) {
    return noStoreMutationJson(
      { error: "Cannot manage entries outside your province" },
      { status: 403 },
    );
  }

  await cleanupDonationFiles(existing as unknown as Record<string, unknown>);
  await prisma.donationRegistry.delete({ where: { id } });
  await syncProjectDonationStatus(existing.projectId);
  invalidateDonationCache();
  invalidateProjectCache(existing.projectId);
  await logSensitiveMutation(
    req,
    session as any,
    "DONATION_REGISTRY_DELETE",
    "donation-registry",
    id,
    {
      projectId: existing.projectId,
      province: existing.province,
    },
  );
  return noStoreMutationJson({ success: true });
}
