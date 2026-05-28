import { LRUCache } from "lru-cache";

interface CacheOptions {
  ttl?: number;
  maxSize?: number;
}

class ReportCache {
  private cache: LRUCache<string, any>;
  private defaultTTL = 5 * 60 * 1000;
  private defaultMaxSize = 100;

  constructor(options: CacheOptions = {}) {
    this.cache = new LRUCache<string, any>({
      max: options.maxSize || this.defaultMaxSize,
      ttl: options.ttl || this.defaultTTL,
      allowStale: false,
      updateAgeOnGet: true,
    });
  }

  set(key: string, value: any, ttl?: number): void {
    this.cache.set(key, value, { ttl: ttl || this.defaultTTL });
  }

  get(key: string): any | undefined {
    return this.cache.get(key);
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }

  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  generateKey(prefix: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .map((key) => `${key}:${params[key]}`)
      .join("|");
    return `${prefix}:${sortedParams}`;
  }

  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    ttl?: number,
  ): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const value = await factory();
    this.set(key, value, ttl);
    return value;
  }
}

export const reportCache = new ReportCache({
  ttl: 10 * 60 * 1000,
  maxSize: 50,
});

export const kpiCache = new ReportCache({
  ttl: 5 * 60 * 1000,
  maxSize: 20,
});

export const chartDataCache = new ReportCache({
  ttl: 3 * 60 * 1000,
  maxSize: 30,
});

export const invalidateCache = (cache: ReportCache, pattern: string) => {
  // Pattern matching is coarse, so clear the target cache.
  cache.clear();
};

export const invalidateAllCaches = () => {
  reportCache.clear();
  kpiCache.clear();
  chartDataCache.clear();
};

export const invalidateReportCaches = () => {
  reportCache.clear();
  kpiCache.clear();
  chartDataCache.clear();
};
