import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

// Keep list queries from selecting large fields.
export const optimizedProjectSelect = {
  id: true,
  cestCode: true,
  title: true,
  year: true,
  province: true,
  status: true,
  liquidationStatus: true,
  implementingAgency: true,
  projectLeader: true,
  secondaryProjectLeader: true,
  totalFunding: true,
  dostFunding: true,
  projectStart: true,
  projectEnd: true,
  updatedAt: true,
} as const;

export const optimizedUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  roleId: true,
  userRole: {
    select: {
      id: true,
      name: true,
      isSystem: true,
    },
  },
  province: true,
  active: true,
  avatar: true,
  department: true,
  position: true,
  lastLogin: true,
  createdAt: true,
} as const;

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export async function paginatedQuery<T>(
  model: any,
  params: PaginationParams,
  where?: any,
  select?: any,
  include?: any,
): Promise<PaginatedResult<T>> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const skip = (page - 1) * limit;

  const orderBy: any = {};
  if (params.sortBy) {
    orderBy[params.sortBy] = params.sortOrder || "desc";
  } else {
    orderBy.updatedAt = "desc";
  }

  const [data, total] = await Promise.all([
    model.findMany({
      where,
      select,
      include,
      orderBy,
      skip,
      take: limit,
    }),
    model.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

export async function batchQuery<T>(
  queries: (() => Promise<T>)[],
  batchSize: number = 5,
): Promise<T[]> {
  const results: T[] = [];

  // Keep DB concurrency bounded.
  for (let i = 0; i < queries.length; i += batchSize) {
    const batch = queries.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map((q) => q()));
    results.push(...batchResults);
  }

  return results;
}

export async function optimizedProjectQuery(filters?: {
  province?: string;
  year?: number;
  status?: string;
  search?: string;
  deleted?: boolean;
}) {
  const where: Prisma.ProjectWhereInput = {
    deleted: filters?.deleted ?? false,
  };

  if (filters?.province) {
    where.province = filters.province;
  }

  if (filters?.year) {
    where.year = filters.year;
  }

  if (filters?.status) {
    where.status = filters.status;
  }

  if (filters?.search) {
    where.OR = [
      { cestCode: { contains: filters.search, mode: "insensitive" } },
      { title: { contains: filters.search, mode: "insensitive" } },
      { implementingAgency: { contains: filters.search, mode: "insensitive" } },
      {
        secondaryImplementingAgency: {
          contains: filters.search,
          mode: "insensitive",
        },
      },
      { projectLeader: { contains: filters.search, mode: "insensitive" } },
      {
        secondaryProjectLeader: {
          contains: filters.search,
          mode: "insensitive",
        },
      },
    ];
  }

  return prisma.project.findMany({
    where,
    select: optimizedProjectSelect,
    orderBy: { updatedAt: "desc" },
  });
}

export async function optimizedUserQuery(filters?: {
  role?: string;
  province?: string;
  active?: boolean;
  search?: string;
}) {
  const where: Prisma.UserWhereInput = {
    deleted: false,
  };

  if (filters?.role) {
    where.role = filters.role;
  }

  if (filters?.province) {
    where.province = filters.province;
  }

  if (filters?.active !== undefined) {
    where.active = filters.active;
  }

  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { email: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  return prisma.user.findMany({
    where,
    select: optimizedUserSelect,
    orderBy: { createdAt: "desc" },
  });
}

export async function getProjectStats(filters?: {
  province?: string;
  year?: number;
}) {
  const where: Prisma.ProjectWhereInput = {
    deleted: false,
  };

  if (filters?.province) {
    where.province = filters.province;
  }

  if (filters?.year) {
    where.year = filters.year;
  }

  const [total, ongoing, completed, forLiquidation, fundingSum] =
    await Promise.all([
      prisma.project.count({ where }),
      prisma.project.count({ where: { ...where, status: "ONGOING" } }),
      prisma.project.count({ where: { ...where, status: "COMPLETED" } }),
      prisma.project.count({
        where: { ...where, liquidationStatus: "FOR_LIQUIDATION" },
      }),
      prisma.project.aggregate({
        where,
        _sum: {
          totalFunding: true,
          dostFunding: true,
        },
      }),
    ]);

  return {
    total,
    ongoing,
    completed,
    forLiquidation,
    totalFunding: fundingSum._sum.totalFunding || 0,
    dostFunding: fundingSum._sum.dostFunding || 0,
  };
}

export async function bulkUpdate<T>(
  model: any,
  updates: { where: any; data: any }[],
): Promise<number> {
  const results = await prisma.$transaction(
    updates.map((update) => model.update(update)),
  );
  return results.length;
}

export async function bulkCreate<T>(model: any, data: any[]): Promise<number> {
  const result = await model.createMany({
    data,
    skipDuplicates: true,
  });
  return result.count;
}

export async function executeWithRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000,
): Promise<T> {
  let lastError: Error | null = null;

  // Retries operation with exponential backoff on failure
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      lastError = error;

      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, delay * attempt));
      }
    }
  }

  throw lastError || new Error("Operation failed after retries");
}

export async function getConnectionStats() {
  try {
    const result = await prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(*) as count FROM pg_stat_activity WHERE datname = current_database()
    `;
    return {
      activeConnections: Number(result[0]?.count) || 0,
    };
  } catch (error) {
    return {
      activeConnections: 0,
    };
  }
}

export async function healthCheck(): Promise<{
  healthy: boolean;
  latency: number;
  error?: string;
}> {
  const start = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    const latency = Date.now() - start;

    return {
      healthy: true,
      latency,
    };
  } catch (error: any) {
    return {
      healthy: false,
      latency: Date.now() - start,
      error: error.message,
    };
  }
}
