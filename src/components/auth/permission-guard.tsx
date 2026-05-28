/**
 * Permission Guard Wrapper
 *
 * Conditionally renders children based on user permissions:
 * - Supports single or multiple permission checks
 * - 'requireAll' flag for strict AND logic
 * - Optional 'fallback' UI (e.g. "Access Denied" or null)
 * - Uses 'usePermissions' hook for RBAC logic
 */
"use client";

import { usePermissions } from "@/hooks/use-permissions";
import { ReactNode } from "react";

interface PermissionGuardProps {
  permission: string | string[];
  requireAll?: boolean;
  children: ReactNode;
  fallback?: ReactNode;
}

export function PermissionGuard({
  permission,
  requireAll = false,
  children,
  fallback = null,
}: PermissionGuardProps) {
  const { can, hasAny, hasAll } = usePermissions();

  let hasAccess = false;

  if (typeof permission === "string") {
    hasAccess = can(permission);
  } else if (requireAll) {
    hasAccess = hasAll(permission);
  } else {
    hasAccess = hasAny(permission);
  }

  if (!hasAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
