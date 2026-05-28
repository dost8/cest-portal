import { getProjectVisibilityFilter } from "@/lib/permissions";
import type { User } from "@/lib/types";

export const PROJECT_EXPORT_PROVINCE_NAMES: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
};

export type ProjectExportUser = Pick<User, "id" | "province" | "email"> & {
  role: string;
};

export function getProjectExportScope(
  user: ProjectExportUser,
  requestedProvinces?: string[],
  year?: number,
  extraWhere?: Record<string, unknown>,
) {
  const visibilityFilter = getProjectVisibilityFilter(user as User);
  const scopedProvince =
    typeof visibilityFilter.province === "string"
      ? visibilityFilter.province
      : undefined;
  const effectiveProvinceFilter = scopedProvince
    ? scopedProvince
    : requestedProvinces?.length
      ? requestedProvinces.length === 1
        ? requestedProvinces[0]
        : { in: requestedProvinces }
      : undefined;

  const andClauses: unknown[] = [];
  const where: Record<string, unknown> = {
    deleted: false,
  };

  if ("OR" in visibilityFilter) {
    andClauses.push(visibilityFilter);
  } else {
    Object.assign(where, visibilityFilter);
  }

  if (effectiveProvinceFilter) {
    where.province = effectiveProvinceFilter;
  }

  const safeYear =
    typeof year === "number" && !Number.isNaN(year) ? year : null;
  if (safeYear) {
    where.year = safeYear;
  }

  if (extraWhere) {
    const { OR, ...rest } = extraWhere as Record<string, unknown>;
    Object.assign(where, rest);
    if (OR) {
      andClauses.push({ OR });
    }
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  return {
    where,
    visibilityFilter,
    requestedProvinces: scopedProvince
      ? [scopedProvince]
      : (requestedProvinces ?? []),
    year: safeYear,
  };
}

export function formatProjectExportDate(value: unknown) {
  if (!value) return "";
  return new Date(value as Date).toISOString().split("T")[0];
}

export function toProjectExportNumber(value: unknown) {
  return Number(value || 0);
}

export function parseProjectExportJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }

  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}
