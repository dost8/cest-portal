import { PrismaClient } from "@prisma/client";
import { portalUserRoles, type PortalUserRole } from "@/lib/types";

type RoleClient =
  | PrismaClient
  | Omit<
      PrismaClient,
      "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
    >;

const SYSTEM_SCOPE_ROLES = new Set<string>(portalUserRoles);
const DISABLED_PORTAL_ROLE_NAMES = new Set<string>(["PROJECT_LEADER"]);

export function isSystemScopeRole(
  role: string | null | undefined,
): role is PortalUserRole {
  return typeof role === "string" && SYSTEM_SCOPE_ROLES.has(role);
}

function assertPortalAssignableRole(roleName: string) {
  if (DISABLED_PORTAL_ROLE_NAMES.has(roleName)) {
    throw new Error(
      "Project Leader is a project contact only and cannot access the portal",
    );
  }
}

export async function resolveUserRoleAssignment(
  prisma: RoleClient,
  input: {
    scopeRole?: string | null;
    roleId?: string | null;
    profileRoleName?: string | null;
    fallbackScopeRole?: string | null;
  },
) {
  const fallbackScopeRole = isSystemScopeRole(input.fallbackScopeRole)
    ? input.fallbackScopeRole
    : "DATA_MANAGER";
  let scopeRole =
    input.scopeRole && isSystemScopeRole(input.scopeRole)
      ? input.scopeRole
      : fallbackScopeRole;

  let assignedRoleId: string | null = null;

  if (input.roleId) {
    const role = await prisma.role.findUnique({
      where: { id: input.roleId },
      select: { id: true, name: true, isSystem: true },
    });

    if (!role) {
      throw new Error("Selected access profile was not found");
    }

    assertPortalAssignableRole(role.name);
    assignedRoleId = role.id;

    if (role.isSystem && isSystemScopeRole(role.name)) {
      scopeRole = role.name;
    }
  } else if (input.profileRoleName) {
    const role = await prisma.role.findUnique({
      where: { name: input.profileRoleName },
      select: { id: true, name: true, isSystem: true },
    });

    if (!role) {
      throw new Error(
        `Access profile "${input.profileRoleName}" was not found`,
      );
    }

    assertPortalAssignableRole(role.name);
    assignedRoleId = role.id;

    if (role.isSystem && isSystemScopeRole(role.name)) {
      scopeRole = role.name;
    }
  } else {
    const systemRole = await prisma.role.findUnique({
      where: { name: scopeRole },
      select: { id: true },
    });

    assignedRoleId = systemRole?.id ?? null;
  }

  return {
    role: scopeRole,
    roleId: assignedRoleId,
  };
}
