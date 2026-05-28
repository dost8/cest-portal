import { NextRequest } from "next/server";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";
import { QUARTER_LABELS, QUARTERS, type Quarter } from "@/lib/quarters";
import {
  logReportChange,
  noStoreJson,
  requireRecentReportSession,
} from "@/lib/report-security";
import {
  getCustomReportDefinitions,
  getElcacReportOptions,
  getFourPsOptions,
  getQuarterlyKpiCards,
  normalizeCustomReportDefinitions,
  normalizeElcacReportOptions,
  normalizeFourPsOptions,
  normalizeQuarterlyKpiCards,
  saveCustomReportDefinitions,
  saveElcacReportOptions,
  saveFourPsOptions,
  saveQuarterlyKpiCards,
} from "@/lib/quarterly-report-config";
import { hasPermission } from "@/lib/rbac";
import { sanitizeString } from "@/lib/sanitize";

type KpiPayload = {
  id?: number | null;
  name?: unknown;
  category?: unknown;
  sortOrder?: unknown;
  isSexDisaggregated?: unknown;
  isIntervention?: unknown;
};

type PstoPayload = {
  id?: number | null;
  name?: unknown;
  shortName?: unknown;
};

type ReportQuarterPayload = {
  id?: number | null;
  year?: unknown;
  quarter?: unknown;
  label?: unknown;
};

class ReportSetupValidationError extends Error {}

async function requireSettingsManage(
  req?: NextRequest,
  options: { requireFreshSession?: boolean } = {},
) {
  const session = await auth();
  if (!session) {
    return { error: noStoreJson({ error: "Unauthorized" }, { status: 401 }) };
  }

  if (!hasPermission(session.user as any, Permissions.SETTINGS_MANAGE)) {
    return { error: noStoreJson({ error: "Forbidden" }, { status: 403 }) };
  }

  if (options.requireFreshSession && req) {
    const recentSessionError = await requireRecentReportSession(
      req,
      session as any,
    );
    if (recentSessionError) return { error: recentSessionError };
  }

  return { session };
}

function toInt(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function cleanText(value: unknown, maxLength = 500) {
  return typeof value === "string" ? sanitizeString(value, maxLength) : "";
}

function uniquePositiveIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0),
    ),
  );
}

function hasDuplicate(values: string[]) {
  const seen = new Set<string>();
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

function normalizeReportQuarters(value: unknown) {
  if (!Array.isArray(value)) {
    throw new ReportSetupValidationError("reportQuarters must be an array");
  }

  return value.map((item: ReportQuarterPayload, index) => {
    const year = Number(item.year);
    const quarter = cleanText(item.quarter, 10).toUpperCase();
    const label =
      cleanText(item.label, 120) || QUARTER_LABELS[quarter as Quarter];

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new ReportSetupValidationError(
        `Reporting period row ${index + 1} needs a valid year`,
      );
    }

    if (!QUARTERS.includes(quarter as Quarter)) {
      throw new ReportSetupValidationError(
        `Reporting period row ${index + 1} needs a valid quarter`,
      );
    }

    return {
      id:
        Number.isInteger(Number(item.id)) && Number(item.id) > 0
          ? Number(item.id)
          : null,
      year,
      quarter,
      label,
    };
  });
}

function normalizeKpis(value: unknown) {
  if (!Array.isArray(value)) {
    throw new ReportSetupValidationError("kpis must be an array");
  }

  return value.map((item: KpiPayload, index) => {
    const name = cleanText(item.name, 200);
    const category = cleanText(item.category, 120);

    if (!name)
      throw new ReportSetupValidationError(`KPI row ${index + 1} needs a name`);
    if (!category)
      throw new ReportSetupValidationError(
        `KPI row ${index + 1} needs a category`,
      );

    return {
      id:
        Number.isInteger(Number(item.id)) && Number(item.id) > 0
          ? Number(item.id)
          : null,
      name,
      category,
      sortOrder: toInt(item.sortOrder, index + 1),
      isSexDisaggregated: Boolean(item.isSexDisaggregated),
      isIntervention: Boolean(item.isIntervention),
    };
  });
}

function normalizePstos(value: unknown) {
  if (!Array.isArray(value)) {
    throw new ReportSetupValidationError("pstos must be an array");
  }

  return value.map((item: PstoPayload, index) => {
    const name = cleanText(item.name, 200);
    const shortName = cleanText(item.shortName, 80);

    if (!name)
      throw new ReportSetupValidationError(
        `PSTO row ${index + 1} needs a name`,
      );
    if (!shortName)
      throw new ReportSetupValidationError(
        `PSTO row ${index + 1} needs a short name`,
      );

    return {
      id:
        Number.isInteger(Number(item.id)) && Number(item.id) > 0
          ? Number(item.id)
          : null,
      name,
      shortName,
    };
  });
}

export async function GET() {
  const access = await requireSettingsManage();
  if (access.error) return access.error;

  const [
    reportQuarters,
    kpis,
    pstos,
    fourPsOptions,
    kpiCards,
    elcacOptions,
    customReports,
  ] = await Promise.all([
    prisma.reportQuarter.findMany({
      orderBy: [{ year: "desc" }, { quarter: "desc" }],
      include: {
        _count: {
          select: {
            cestEntries: true,
            fourPsEntries: true,
            fourPsEngagements: true,
            epahpEntries: true,
          },
        },
      },
    }),
    prisma.qrCestKpi.findMany({
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { entries: true } } },
    }),
    prisma.psto.findMany({
      orderBy: { id: "asc" },
      include: { _count: { select: { cestEntries: true } } },
    }),
    getFourPsOptions(),
    getQuarterlyKpiCards(),
    getElcacReportOptions(),
    getCustomReportDefinitions(),
  ]);

  return noStoreJson({
    reportQuarters,
    kpis,
    pstos,
    fourPsOptions,
    kpiCards,
    elcacOptions,
    customReports,
  });
}

export async function PUT(req: NextRequest) {
  const access = await requireSettingsManage(req, {
    requireFreshSession: true,
  });
  if (access.error) return access.error;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return noStoreJson({ error: "Invalid JSON body" }, { status: 400 });
    }

    const reportQuarters = normalizeReportQuarters(body?.reportQuarters);
    const kpis = normalizeKpis(body?.kpis);
    const pstos = normalizePstos(body?.pstos);
    const deletedReportQuarterIds = uniquePositiveIds(
      body?.deletedReportQuarterIds,
    );
    const deletedKpiIds = uniquePositiveIds(body?.deletedKpiIds);
    const deletedPstoIds = uniquePositiveIds(body?.deletedPstoIds);
    const fourPsOptions = normalizeFourPsOptions(body?.fourPsOptions);
    const kpiCards = normalizeQuarterlyKpiCards(body?.kpiCards);
    const elcacOptions = normalizeElcacReportOptions(body?.elcacOptions);
    const customReports = normalizeCustomReportDefinitions(body?.customReports);

    const periodKeys = reportQuarters.map(
      (period) => `${period.year}-${period.quarter}`,
    );
    if (hasDuplicate(periodKeys)) {
      return noStoreJson(
        { error: "Reporting periods must be unique by year and quarter" },
        { status: 400 },
      );
    }

    if (hasDuplicate(kpis.map((kpi) => kpi.name))) {
      return noStoreJson(
        { error: "KPI names must be unique" },
        { status: 400 },
      );
    }

    if (hasDuplicate(pstos.map((psto) => psto.name))) {
      return noStoreJson(
        { error: "PSTO names must be unique" },
        { status: 400 },
      );
    }

    const [usedPeriods, usedKpis, usedPstos] = await Promise.all([
      deletedReportQuarterIds.length
        ? prisma.reportQuarter.findMany({
            where: {
              id: { in: deletedReportQuarterIds },
              OR: [
                { cestEntries: { some: {} } },
                { fourPsEntries: { some: {} } },
                { fourPsEngagements: { some: {} } },
                { epahpEntries: { some: {} } },
              ],
            },
            select: { year: true, quarter: true },
          })
        : Promise.resolve([]),
      deletedKpiIds.length
        ? prisma.qrCestKpi.findMany({
            where: { id: { in: deletedKpiIds }, entries: { some: {} } },
            select: { name: true },
          })
        : Promise.resolve([]),
      deletedPstoIds.length
        ? prisma.psto.findMany({
            where: { id: { in: deletedPstoIds }, cestEntries: { some: {} } },
            select: { name: true },
          })
        : Promise.resolve([]),
    ]);

    if (usedPeriods.length > 0) {
      return noStoreJson(
        {
          error: `Cannot delete reporting periods with saved entries: ${usedPeriods.map((period) => `${period.quarter} ${period.year}`).join(", ")}`,
        },
        { status: 409 },
      );
    }

    if (usedKpis.length > 0) {
      return noStoreJson(
        {
          error: `Cannot delete KPIs with saved entries: ${usedKpis.map((kpi) => kpi.name).join(", ")}`,
        },
        { status: 409 },
      );
    }

    if (usedPstos.length > 0) {
      return noStoreJson(
        {
          error: `Cannot delete PSTOs with saved entries: ${usedPstos.map((psto) => psto.name).join(", ")}`,
        },
        { status: 409 },
      );
    }

    await prisma.$transaction(async (tx) => {
      if (deletedReportQuarterIds.length > 0) {
        await tx.reportQuarter.deleteMany({
          where: { id: { in: deletedReportQuarterIds } },
        });
      }

      for (const period of reportQuarters) {
        if (period.id) {
          await tx.reportQuarter.update({
            where: { id: period.id },
            data: {
              year: period.year,
              quarter: period.quarter,
              label: period.label,
            },
          });
        } else {
          await tx.reportQuarter.create({
            data: {
              year: period.year,
              quarter: period.quarter,
              label: period.label,
            },
          });
        }
      }

      if (deletedKpiIds.length > 0) {
        await tx.qrCestKpi.deleteMany({ where: { id: { in: deletedKpiIds } } });
      }

      if (deletedPstoIds.length > 0) {
        await tx.psto.deleteMany({ where: { id: { in: deletedPstoIds } } });
      }

      for (const kpi of kpis) {
        if (kpi.id) {
          await tx.qrCestKpi.update({
            where: { id: kpi.id },
            data: {
              name: kpi.name,
              category: kpi.category,
              sortOrder: kpi.sortOrder,
              isSexDisaggregated: kpi.isSexDisaggregated,
              isIntervention: kpi.isIntervention,
            },
          });
        } else {
          await tx.qrCestKpi.create({
            data: {
              name: kpi.name,
              category: kpi.category,
              sortOrder: kpi.sortOrder,
              isSexDisaggregated: kpi.isSexDisaggregated,
              isIntervention: kpi.isIntervention,
            },
          });
        }
      }

      for (const psto of pstos) {
        if (psto.id) {
          await tx.psto.update({
            where: { id: psto.id },
            data: {
              name: psto.name,
              shortName: psto.shortName,
            },
          });
        } else {
          await tx.psto.create({
            data: {
              name: psto.name,
              shortName: psto.shortName,
            },
          });
        }
      }
    });

    await Promise.all([
      saveFourPsOptions(fourPsOptions, access.session.user.email),
      saveQuarterlyKpiCards(kpiCards, access.session.user.email),
      saveElcacReportOptions(elcacOptions, access.session.user.email),
      saveCustomReportDefinitions(customReports, access.session.user.email),
    ]);
    invalidateQuarterlyReportCache("cest");
    invalidateQuarterlyReportCache("fourPs");
    invalidateQuarterlyReportCache("epahp");
    invalidateQuarterlyReportCache("elcac");

    await logReportChange(req, access.session as any, "REPORT_SETUP_UPDATE", {
      reportType: "quarterly-cest",
      reportQuarters: reportQuarters.length,
      kpis: kpis.length,
      pstos: pstos.length,
      deletedReportQuarters: deletedReportQuarterIds.length,
      deletedKpis: deletedKpiIds.length,
      deletedPstos: deletedPstoIds.length,
    });

    const [savedReportQuarters, savedKpis, savedPstos] = await Promise.all([
      prisma.reportQuarter.findMany({
        orderBy: [{ year: "desc" }, { quarter: "desc" }],
        include: {
          _count: {
            select: {
              cestEntries: true,
              fourPsEntries: true,
              fourPsEngagements: true,
              epahpEntries: true,
            },
          },
        },
      }),
      prisma.qrCestKpi.findMany({
        orderBy: { sortOrder: "asc" },
        include: { _count: { select: { entries: true } } },
      }),
      prisma.psto.findMany({
        orderBy: { id: "asc" },
        include: { _count: { select: { cestEntries: true } } },
      }),
    ]);

    return noStoreJson({
      reportQuarters: savedReportQuarters,
      kpis: savedKpis,
      pstos: savedPstos,
      fourPsOptions,
      kpiCards,
      elcacOptions,
      customReports,
    });
  } catch (error) {
    if (error instanceof ReportSetupValidationError) {
      return noStoreJson({ error: error.message }, { status: 400 });
    }

    return noStoreJson(
      { error: "Failed to save CEST report setup" },
      { status: 500 },
    );
  }
}
