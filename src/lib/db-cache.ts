import { prisma } from "@/lib/prisma";

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
  staleWhileRevalidate: number;
  isRefreshing?: boolean;
}

const MAX_CACHE_SIZE = 500;
const STALE_MULTIPLIER = 3;

class DatabaseCache {
  private cache: Map<string, CacheEntry<any>>;
  private defaultTTL: number = 5 * 60 * 1000;

  constructor() {
    this.cache = new Map();
    this.startCleanupInterval();
  }

  // ... (rest of the class implementation)

  private startCleanupInterval() {
    const cleanupTimer = setInterval(() => {
      this.cleanup();
    }, 60 * 1000);
    cleanupTimer.unref?.();
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      const maxAge = entry.ttl + entry.staleWhileRevalidate;
      if (now - entry.timestamp > maxAge) {
        this.cache.delete(key);
      }
    }
  }

  private evictOldest() {
    if (this.cache.size < MAX_CACHE_SIZE) return;
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }
    if (oldestKey) this.cache.delete(oldestKey);
  }

  /**
   * Retrieves data from cache or fetches fresh data if expired/missing.
   * Implements stale-while-revalidate pattern.
   */
  async get<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttl: number = this.defaultTTL,
  ): Promise<T> {
    const cached = this.cache.get(key);
    const now = Date.now();
    const staleTTL = ttl * STALE_MULTIPLIER;

    if (cached) {
      const age = now - cached.timestamp;

      // Returns cached data immediately if fresh
      if (age < cached.ttl) {
        return cached.data as T;
      }

      // Returns stale data while fetching fresh in background
      if (
        age < cached.ttl + cached.staleWhileRevalidate &&
        !cached.isRefreshing
      ) {
        cached.isRefreshing = true;
        fetcher()
          .then((freshData) => {
            this.cache.set(key, {
              data: freshData,
              timestamp: Date.now(),
              ttl,
              staleWhileRevalidate: staleTTL,
              isRefreshing: false,
            });
          })
          .catch(() => {
            cached.isRefreshing = false;
          });
        return cached.data as T;
      }
    }

    try {
      // Fetches fresh data if cache miss or fully expired
      const data = await fetcher();
      this.evictOldest();
      this.cache.set(key, {
        data,
        timestamp: now,
        ttl,
        staleWhileRevalidate: staleTTL,
        isRefreshing: false,
      });
      return data;
    } catch (error) {
      // Fallback to stale cache if fetch fails
      if (cached) {
        return cached.data as T;
      }
      throw error;
    }
  }

  invalidate(pattern?: string) {
    if (!pattern) {
      this.cache.clear();
      return;
    }

    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }

  invalidateKey(key: string) {
    this.cache.delete(key);
  }

  getStats() {
    return {
      size: this.cache.size,
      maxSize: MAX_CACHE_SIZE,
      keys: Array.from(this.cache.keys()),
    };
  }
}

export const dbCache = new DatabaseCache();

// Domain cache helpers.

export async function getCachedProjects(
  filters?: any,
  ttl: number = 2 * 60 * 1000,
) {
  const key = `projects:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.project.findMany({
        where: filters,
        select: {
          id: true,
          cestCode: true,
          title: true,
          year: true,
          province: true,
          status: true,
          liquidationStatus: true,
          implementingAgency: true,
          totalFunding: true,
          projectStart: true,
          projectEnd: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
      });
    },
    ttl,
  );
}

export async function getCachedProjectById(
  id: string,
  ttl: number = 5 * 60 * 1000,
) {
  const key = `project:${id}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.project.findUnique({
        where: { id },
        include: {
          donationRegistry: true,
          projectRequirementChecklist: true,
          liquidationDocChecklist: true,
        },
      });
    },
    ttl,
  );
}

export async function getCachedUsers(
  filters?: any,
  ttl: number = 5 * 60 * 1000,
) {
  const key = `users:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.user.findMany({
        where: filters,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          province: true,
          active: true,
          createdAt: true,
          lastLogin: true,
        },
        orderBy: { createdAt: "desc" },
      });
    },
    ttl,
  );
}

export async function getCachedQuarterlyReports(
  type: "cest" | "fourPs" | "elcac" | "epahp",
  filters?: any,
  ttl: number = 10 * 60 * 1000,
) {
  const key = `qr:${type}:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      switch (type) {
        case "cest":
          return prisma.qrCestEntry.findMany({
            where: filters,
            include: {
              quarter: true,
              kpi: true,
              psto: true,
            },
          });
        case "fourPs":
          return prisma.qrFourPsEntry.findMany({
            where: filters,
            include: {
              quarter: true,
            },
          });
        case "elcac":
          return {
            lge: await prisma.qrElcacLgeEntry.findMany({
              where: filters,
              include: {
                project: true,
              },
            }),
            prlec: await prisma.qrElcacPrlecEntry.findMany({
              where: filters,
              include: {
                project: true,
              },
            }),
          };
        case "epahp":
          return prisma.qrEpahpEntry.findMany({
            where: filters,
            include: {
              quarter: true,
              program: true,
            },
          });
      }
    },
    ttl,
  );
}

export async function getCachedDashboardStats(ttl: number = 5 * 60 * 1000) {
  const key = "dashboard:stats";
  return dbCache.get(
    key,
    async () => {
      const [
        totalProjects,
        ongoingProjects,
        completedProjects,
        totalFunding,
        activeUsers,
      ] = await Promise.all([
        prisma.project.count({ where: { deleted: false } }),
        prisma.project.count({ where: { status: "ONGOING", deleted: false } }),
        prisma.project.count({
          where: { status: "COMPLETED", deleted: false },
        }),
        prisma.project.aggregate({
          where: { deleted: false },
          _sum: { totalFunding: true },
        }),
        prisma.user.count({ where: { active: true, deleted: false } }),
      ]);

      return {
        totalProjects,
        ongoingProjects,
        completedProjects,
        totalFunding: totalFunding._sum.totalFunding || 0,
        activeUsers,
      };
    },
    ttl,
  );
}

export async function getCachedLogbook(
  type: "internal" | "incoming" | "outgoing",
  filters?: any,
  ttl: number = 2 * 60 * 1000,
) {
  const key = `logbook:${type}:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return (prisma as any).logbook.findMany({
        where: { ...filters, type },
        orderBy: { date: "desc" },
      });
    },
    ttl,
  );
}

export async function getCachedBudgetAllocations(
  filters?: any,
  ttl: number = 5 * 60 * 1000,
) {
  const key = `budget:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.budgetAllocation.findMany({
        where: filters,
        orderBy: [{ province: "asc" }, { year: "asc" }],
      });
    },
    ttl,
  );
}

export async function getCachedDocChecklist(
  filters?: any,
  ttl: number = 2 * 60 * 1000,
) {
  const key = `docChecklist:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.liquidationDocChecklist.findMany({
        where: filters,
        include: {
          project: {
            select: {
              id: true,
              cestCode: true,
              title: true,
              province: true,
              year: true,
              dostFunding: true,
              projectLeader: true,
            },
          },
        },
        orderBy: [{ seqNo: "asc" }],
      });
    },
    ttl,
  );
}

export async function getCachedDonations(
  filters?: any,
  ttl: number = 2 * 60 * 1000,
) {
  const key = `donations:${JSON.stringify(filters || {})}`;
  return dbCache.get(
    key,
    async () => {
      return prisma.donationRegistry.findMany({
        where: filters,
        include: {
          project: {
            select: { id: true, cestCode: true, title: true },
          },
        },
        orderBy: { seqNo: "asc" },
      });
    },
    ttl,
  );
}

// Cache invalidation helpers.

export function invalidateBudgetCache() {
  dbCache.invalidate("budget:");
}

export function invalidateDocChecklistCache() {
  dbCache.invalidate("docChecklist:");
}

export function invalidateDonationCache() {
  dbCache.invalidate("donations:");
}

export function invalidateFundUtilizationCache() {
  dbCache.invalidate("fundUtilization:");
}

export function invalidateAnnouncementCache() {
  dbCache.invalidate("announcements:");
}

export function invalidateNotificationRuleCache() {
  dbCache.invalidate("notificationRules:");
}

export function invalidateRoleCache() {
  dbCache.invalidate("roles:");
}

export function invalidateProjectCache(projectId?: string) {
  if (projectId) {
    dbCache.invalidateKey(`project:${projectId}`);
    dbCache.invalidate(`mapProjectDetail:${projectId}:`);
  }
  dbCache.invalidate("projects:");
  dbCache.invalidate("mapProjects:");
  dbCache.invalidate("provinceSummary:");
  dbCache.invalidate("dashboard:");
  dbCache.invalidate("dashboard:stats");
  dbCache.invalidate("projectPdfExport:");
  dbCache.invalidate("projectExport:");
  dbCache.invalidate("documentsRegistry:");
  dbCache.invalidate("donations:");
  dbCache.invalidate("docChecklist:");
  dbCache.invalidate("liquidationSummary:");
  dbCache.invalidate("notificationLogs:");
}

export function invalidateUserCache(userId?: string) {
  if (userId) {
    dbCache.invalidateKey(`user:${userId}`);
  }
  dbCache.invalidate("users:");
}

export function invalidateNotificationLogCache() {
  dbCache.invalidate("notificationLogs:");
}

export function invalidateQuarterlyReportCache(type?: string) {
  dbCache.invalidate("reportQuarters:");
  dbCache.invalidate("quarterlyBootstrap:");
  if (type) {
    dbCache.invalidate(`qr:${type}`);
  } else {
    dbCache.invalidate("qr:");
  }
}

export function invalidateLogbookCache(type?: string) {
  dbCache.invalidate("logbook:page:");
  dbCache.invalidate("logbook:stats");
  dbCache.invalidate("logbook:duplicates:");
  if (type) {
    dbCache.invalidate(`logbook:${type}`);
  } else {
    dbCache.invalidate("logbook:");
  }
}

export function invalidateAllCache() {
  dbCache.invalidate();
}
