import { User } from "@/lib/types";
import { Permission, ROLE_PERMISSIONS, Role } from "@/config/permissions";

export function isAdminUser(
  user: Pick<User, "role"> | null | undefined,
): boolean {
  const role = String(user?.role ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return (
    role === "ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "SUPERADMIN" ||
    role === "SYSTEM_ADMINISTRATOR"
  );
}

function getEffectivePermissions(user: User): Permission[] {
  if (
    Array.isArray(user.permissions) &&
    (user.permissionsFromRoleProfile || user.permissions.length > 0)
  ) {
    return user.permissions as Permission[];
  }

  return ROLE_PERMISSIONS[String(user.role).trim().toUpperCase() as Role] || [];
}

export function hasPermission(
  user: User | null | undefined,
  permission: Permission,
): boolean {
  if (!user || !user.role) {
    return false;
  }

  if (isAdminUser(user)) {
    return true;
  }

  const userPermissions = getEffectivePermissions(user);

  return userPermissions.includes(permission);
}

export function hasAnyPermission(
  user: User | null | undefined,
  permissions: Permission[],
): boolean {
  if (!user || !user.role) {
    return false;
  }

  if (isAdminUser(user)) {
    return true;
  }

  const userPermissions = getEffectivePermissions(user);

  return permissions.some((p) => userPermissions.includes(p));
}

export function getUserPermissions(
  user: User | null | undefined,
): Permission[] {
  if (!user || !user.role) {
    return [];
  }
  if (isAdminUser(user)) {
    return ROLE_PERMISSIONS.ADMIN;
  }

  return getEffectivePermissions(user);
}
