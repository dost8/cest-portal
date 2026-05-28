"use client";

import { useSession } from "next-auth/react";
import { ROLE_PERMISSIONS, type Role } from "@/config/permissions";

export function usePermissions() {
  const { data: session } = useSession();
  const userPermissions = session?.user?.permissions || [];
  const userRole = session?.user?.role;
  const permissionsFromRoleProfile = Boolean(
    session?.user?.permissionsFromRoleProfile,
  );
  const rolePermissions = userRole
    ? ROLE_PERMISSIONS[userRole as Role] || []
    : [];
  const effectivePermissions =
    (permissionsFromRoleProfile || userPermissions.length > 0) &&
    userRole !== "ADMIN"
      ? userPermissions
      : rolePermissions;

  const can = (permission: string) => {
    if (userRole === "ADMIN") return true;
    return effectivePermissions.includes(permission);
  };

  const hasAny = (permissions: string[]) => {
    if (userRole === "ADMIN") return true;
    return permissions.some((p) => effectivePermissions.includes(p));
  };

  const hasAll = (permissions: string[]) => {
    if (userRole === "ADMIN") return true;
    return permissions.every((p) => effectivePermissions.includes(p));
  };

  return {
    can,
    hasAny,
    hasAll,
    role: userRole,
    permissions: effectivePermissions,
  };
}
