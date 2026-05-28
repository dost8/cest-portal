import type { Prisma } from "@prisma/client";
import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const USER_PAGE_TTL = 60 * 1000;
const USER_STATS_TTL = 60 * 1000;
const PORTAL_ONLY_USER_FILTER: Prisma.UserWhereInput = {
  NOT: [
    { role: "PROJECT_LEADER" },
    { userRole: { is: { name: "PROJECT_LEADER" } } },
  ],
};

export interface UserListItem {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string | null;
  roleProfileName: string;
  province: string | null;
  mobile: string | null;
  active: boolean;
  deleted: boolean;
  deletedAt: string | null;
  lastLogin: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPageData {
  users: UserListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface UserStatsData {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  adminUsers: number;
}

function serializeUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  roleId: string | null;
  userRole: { name: string } | null;
  province: string | null;
  mobile: string | null;
  active: boolean;
  deleted: boolean;
  deletedAt: Date | null;
  lastLogin: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): UserListItem {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roleId: user.roleId,
    roleProfileName: user.userRole?.name || user.role,
    province: user.province,
    mobile: user.mobile,
    active: user.active,
    deleted: user.deleted,
    deletedAt: user.deletedAt?.toISOString() || null,
    lastLogin: user.lastLogin?.toISOString() || null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function buildUserWhere({
  search,
  role,
  status,
  province,
}: {
  search?: string | null;
  role?: string | null;
  status?: string | null;
  province?: string | null;
}): Prisma.UserWhereInput {
  const where: Prisma.UserWhereInput = {
    deleted: false,
    ...PORTAL_ONLY_USER_FILTER,
  };
  const andConditions: Prisma.UserWhereInput[] = [];

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { province: { contains: search, mode: "insensitive" } },
      { mobile: { contains: search, mode: "insensitive" } },
    ];
  }

  if (role && role !== "all") {
    andConditions.push({
      OR: [{ role: role }, { userRole: { is: { name: role } } }],
    });
  }

  if (status === "active") where.active = true;
  if (status === "inactive") where.active = false;
  if (province && province !== "all") where.province = province;
  if (andConditions.length > 0) where.AND = andConditions;

  return where;
}

function buildUserOrderBy(
  sortField: string,
  sortOrder: "asc" | "desc",
): Prisma.UserOrderByWithRelationInput[] {
  const direction: Prisma.SortOrder = sortOrder === "asc" ? "asc" : "desc";

  switch (sortField) {
    case "name":
    case "email":
    case "province":
    case "lastLogin":
    case "createdAt":
      return [
        { [sortField]: direction } as Prisma.UserOrderByWithRelationInput,
        { name: "asc" },
      ];
    case "status":
      return [{ active: direction }, { name: "asc" }];
    case "role":
      return [
        { userRole: { name: direction } },
        { role: direction },
        { name: "asc" },
      ];
    default:
      return [{ role: direction }, { name: "asc" }];
  }
}

export async function getUserPageData({
  page,
  pageSize,
  search,
  role,
  status,
  province,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search?: string | null;
  role?: string | null;
  status?: string | null;
  province?: string | null;
  sortField: string;
  sortOrder: "asc" | "desc";
}): Promise<UserPageData> {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(10, pageSize));
  const skip = (safePage - 1) * safePageSize;
  const where = buildUserWhere({ search, role, status, province });
  const orderBy = buildUserOrderBy(sortField, sortOrder);

  return dbCache.get(
    `users:page:${JSON.stringify({
      page: safePage,
      pageSize: safePageSize,
      search: search || null,
      role: role || null,
      status: status || null,
      province: province || null,
      sortField,
      sortOrder,
    })}`,
    async () => {
      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          orderBy,
          skip,
          take: safePageSize,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            roleId: true,
            userRole: {
              select: {
                name: true,
              },
            },
            province: true,
            mobile: true,
            active: true,
            deleted: true,
            deletedAt: true,
            lastLogin: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.user.count({ where }),
      ]);

      return {
        users: users.map(serializeUser),
        total,
        page: safePage,
        pageSize: safePageSize,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      };
    },
    USER_PAGE_TTL,
  );
}

export async function getUserStatsData(): Promise<UserStatsData> {
  return dbCache.get(
    "users:stats",
    async () => {
      const [totalUsers, activeUsers, adminUsers] = await Promise.all([
        prisma.user.count({
          where: { deleted: false, ...PORTAL_ONLY_USER_FILTER },
        }),
        prisma.user.count({
          where: { deleted: false, active: true, ...PORTAL_ONLY_USER_FILTER },
        }),
        prisma.user.count({
          where: { deleted: false, role: "ADMIN", ...PORTAL_ONLY_USER_FILTER },
        }),
      ]);

      return {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        adminUsers,
      };
    },
    USER_STATS_TTL,
  );
}

export async function getUserExportData({
  search,
  role,
  status,
  province,
  sortField,
  sortOrder,
}: {
  search?: string | null;
  role?: string | null;
  status?: string | null;
  province?: string | null;
  sortField?: string;
  sortOrder?: "asc" | "desc";
}): Promise<UserListItem[]> {
  const effectiveSortField = sortField || "role";
  const effectiveSortOrder = sortOrder === "desc" ? "desc" : "asc";
  const where = buildUserWhere({ search, role, status, province });
  const orderBy = buildUserOrderBy(effectiveSortField, effectiveSortOrder);

  return dbCache.get(
    `users:export:${JSON.stringify({
      search: search || null,
      role: role || null,
      status: status || null,
      province: province || null,
      sortField: effectiveSortField,
      sortOrder: effectiveSortOrder,
    })}`,
    async () => {
      const users = await prisma.user.findMany({
        where,
        orderBy,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          roleId: true,
          userRole: {
            select: {
              name: true,
            },
          },
          province: true,
          mobile: true,
          active: true,
          deleted: true,
          deletedAt: true,
          lastLogin: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      return users.map(serializeUser);
    },
    USER_PAGE_TTL,
  );
}
