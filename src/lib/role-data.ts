import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const ROLE_PAGE_TTL = 60 * 1000;
const ROLE_STATS_TTL = 60 * 1000;
const HIDDEN_PORTAL_ROLE_NAMES = ["PROJECT_LEADER"];

export interface RoleListItem {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  updatedAt: string;
  _count: {
    users: number;
    permissions: number;
  };
}

export interface RolePageData {
  roles: RoleListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface RoleStatsData {
  totalRoles: number;
  systemRoles: number;
  customRoles: number;
  totalUsers: number;
}

function buildRoleWhere({
  search,
  type,
}: {
  search?: string | null;
  type?: string | null;
}) {
  const where: Record<string, unknown> = {
    name: { notIn: HIDDEN_PORTAL_ROLE_NAMES },
  };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  if (type === "system") where.isSystem = true;
  if (type === "custom") where.isSystem = false;

  return where;
}

function buildRoleOrderBy(sortField: string, sortOrder: "asc" | "desc") {
  const direction = sortOrder === "asc" ? "asc" : "desc";

  switch (sortField) {
    case "updatedAt":
    case "name":
      return [{ [sortField]: direction }];
    case "users":
      return [{ users: { _count: direction } }, { name: "asc" as const }];
    case "permissions":
      return [{ permissions: { _count: direction } }, { name: "asc" as const }];
    default:
      return [{ name: direction }];
  }
}

export async function getRolePageData({
  page,
  pageSize,
  search,
  type,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search?: string | null;
  type?: string | null;
  sortField: string;
  sortOrder: "asc" | "desc";
}): Promise<RolePageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(10, pageSize));
  const where = buildRoleWhere({ search, type });
  const skip = (safePage - 1) * safePageSize;
  const orderBy = buildRoleOrderBy(sortField, sortOrder);

  return dbCache.get(
    `roles:page:${JSON.stringify({
      page: safePage,
      pageSize: safePageSize,
      search: search || null,
      type: type || null,
      sortField,
      sortOrder,
    })}`,
    async () => {
      const [roles, total] = await Promise.all([
        prisma.role.findMany({
          where,
          include: {
            _count: {
              select: { users: true, permissions: true },
            },
          },
          orderBy: orderBy as any,
          skip,
          take: safePageSize,
        }),
        prisma.role.count({ where }),
      ]);

      return {
        roles: roles.map((role) => ({
          id: role.id,
          name: role.name,
          description: role.description,
          isSystem: role.isSystem,
          updatedAt: role.updatedAt.toISOString(),
          _count: {
            users: role._count.users,
            permissions: role._count.permissions,
          },
        })),
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      };
    },
    ROLE_PAGE_TTL,
  );
}

export async function getRoleStatsData(): Promise<RoleStatsData> {
  return dbCache.get(
    "roles:stats",
    async () => {
      const [totalRoles, systemRoles, userCounts] = await Promise.all([
        prisma.role.count({
          where: { name: { notIn: HIDDEN_PORTAL_ROLE_NAMES } },
        }),
        prisma.role.count({
          where: { isSystem: true, name: { notIn: HIDDEN_PORTAL_ROLE_NAMES } },
        }),
        prisma.role.findMany({
          where: { name: { notIn: HIDDEN_PORTAL_ROLE_NAMES } },
          select: {
            _count: {
              select: { users: true },
            },
          },
        }),
      ]);

      const totalUsers = userCounts.reduce(
        (sum, role) => sum + role._count.users,
        0,
      );

      return {
        totalRoles,
        systemRoles,
        customRoles: totalRoles - systemRoles,
        totalUsers,
      };
    },
    ROLE_STATS_TTL,
  );
}
