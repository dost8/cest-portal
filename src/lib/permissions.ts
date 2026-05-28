import { User, Project } from "@/lib/types";
import { hasPermission, isAdminUser } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

// Re-export for backward compatibility
export type { User, Project } from "@/lib/types";

const PROVINCE_SCOPED_ROLES = new Set(["DATA_MANAGER", "COORDINATOR"]);
const PROVINCE_NAME_MAP: Record<string, string> = {
  BILIRAN: "Biliran",
  LEYTE: "Leyte",
  SOUTHERN_LEYTE: "Southern Leyte",
  SOUTHERNLEYTE: "Southern Leyte",
  SAMAR: "Samar",
  WESTERN_SAMAR: "Samar",
  WESTERNSAMAR: "Samar",
  EASTERN_SAMAR: "Eastern Samar",
  EASTERNSAMAR: "Eastern Samar",
  NORTHERN_SAMAR: "Northern Samar",
  NORTHERNSAMAR: "Northern Samar",
};

export function normalizeProvinceName(
  province: string | null | undefined,
): string | null {
  if (!province) return null;

  const trimmed = province.trim();
  if (!trimmed) return null;

  const key = trimmed.toUpperCase().replace(/[\s-]+/g, "_");
  return PROVINCE_NAME_MAP[key] ?? trimmed;
}

export function isProvinceScopedUser(user: User): boolean {
  return PROVINCE_SCOPED_ROLES.has(user.role);
}

export function getScopedProvince(user: User): string | null {
  return isProvinceScopedUser(user)
    ? normalizeProvinceName(user.province)
    : null;
}

export function canAccessProvince(
  user: User,
  province: string | null | undefined,
): boolean {
  const scopedProvince = getScopedProvince(user);
  if (!scopedProvince || !province) return true;
  return scopedProvince === normalizeProvinceName(province);
}

export function getProjectVisibilityFilter(
  user: User,
): Record<string, unknown> {
  const scopedProvince = getScopedProvince(user);

  if (scopedProvince) {
    return { province: scopedProvince };
  }

  if (user.role === "PROJECT_LEADER" && user.email) {
    return {
      OR: [
        { projectLeaderEmail: user.email },
        { secondaryProjectLeaderEmail: user.email },
      ],
    };
  }

  if (user.role === "PROJECT_LEADER") {
    return { id: "__no_project_leader_email__" };
  }

  return {};
}

export function getRequestedProvinces(
  searchParams: URLSearchParams,
): string[] | undefined {
  const multiProvince = searchParams.get("provinces");
  if (multiProvince) {
    const values = multiProvince
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    return values.length > 0 ? Array.from(new Set(values)) : undefined;
  }

  const province = searchParams.get("province")?.trim();
  return province ? [province] : undefined;
}

export function canCreateProject(user: User): boolean {
  return hasPermission(user, Permissions.PROJECT_CREATE);
}

export function canEditProject(user: User, project: Project): boolean {
  if (!hasPermission(user, Permissions.PROJECT_EDIT)) {
    return false;
  }

  if (isAdminUser(user)) return true;

  if (isProvinceScopedUser(user)) {
    return canAccessProvince(user, project.province);
  }

  // Project leaders can edit their own projects.
  if (user.role === "PROJECT_LEADER") {
    return (
      project.projectLeaderEmail === user.email ||
      project.secondaryProjectLeaderEmail === user.email
    );
  }

  return false;
}

export function canDeleteProject(user: User, project: Project): boolean {
  if (!hasPermission(user, Permissions.PROJECT_DELETE)) {
    return false;
  }

  if (isAdminUser(user)) return true;

  if (isProvinceScopedUser(user)) {
    return canAccessProvince(user, project.province);
  }

  return false;
}

export function canViewBudget(user: User): boolean {
  return hasPermission(user, Permissions.BUDGET_VIEW);
}
