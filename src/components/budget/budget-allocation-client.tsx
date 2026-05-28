"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle,
  DollarSign,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
  Pencil,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { TableEmptyState } from "@/components/ui/empty-state";
import {
  DataTableFilters,
  Pagination,
} from "@/components/layout/data-table-layout";
import { PageLayout } from "@/components/layout/page-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { Permissions } from "@/config/permissions";
import { usePermissions } from "@/hooks/use-permissions";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { provinces, provinceLabels } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

interface BudgetItem {
  id: string;
  province: string;
  year: number;
  allotted: number;
  ciiGia: number;
  leverageFund: number;
  dostInvested: number;
  actualUtilized: number;
  counterpart: number;
  cest2: number;
  others: number;
}

interface BudgetAnalytics {
  utilizationRate: number;
  leverageRatio: number;
  variance: number;
  trendDirection: "up" | "down" | "stable";
  trendPercentage: number;
}

interface BudgetStatsData {
  totalItems: number;
  totalAllotted: number;
  totalInvested: number;
  totalUtilized: number;
  totalCounterpart: number;
  analytics: BudgetAnalytics;
}

interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

interface Props {
  initialItems: BudgetItem[];
  initialPagination: PaginationData;
  initialStats: BudgetStatsData;
  availableYears: number[];
  scopedProvince?: string | null;
}

const emptyForm = {
  province: "",
  year: "",
  allotted: "",
  ciiGia: "",
  leverageFund: "",
  dostInvested: "",
  actualUtilized: "",
  counterpart: "",
  cest2: "",
  others: "",
};

const formatBudgetCurrency = (value: number) => formatCurrency(value ?? 0);
const formatPercentage = (value: number) => `${value.toFixed(1)}%`;
const formatVarianceDisplay = (allotted: number, utilized: number) =>
  allotted > 0 && utilized > 0
    ? formatPercentage(((allotted - utilized) / allotted) * 100)
    : "-";
const normalizeBudgetProvince = (province: string) =>
  province === "CEST RPMO" ? "CEST_RPMO" : province;
const getBudgetProvinceLabel = (province: string) =>
  provinceLabels[normalizeBudgetProvince(province)] || province;
export function BudgetAllocationClient({
  initialItems,
  initialPagination,
  initialStats,
  availableYears,
  scopedProvince,
}: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { can } = usePermissions();
  const [items, setItems] = useState(initialItems);
  const [pagination, setPagination] = useState(initialPagination);
  const [stats, setStats] = useState(initialStats);
  const [years, setYears] = useState(availableYears);
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.limit);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [utilizationFilter, setUtilizationFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BudgetItem | null>(null);
  const [form, setForm] = useState({
    ...emptyForm,
    province: scopedProvince || "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const initialized = useRef(true);

  const fetchData = useCallback(
    async (options?: {
      page?: number;
      limit?: number;
      signal?: AbortSignal;
    }) => {
      const nextPage = options?.page ?? currentPage;
      const nextLimit = options?.limit ?? pageSize;
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (search) params.set("search", search);
      if (yearFilter) params.set("year", yearFilter);
      if (minBudget) params.set("minBudget", minBudget);
      if (maxBudget) params.set("maxBudget", maxBudget);
      if (utilizationFilter) params.set("utilizationRate", utilizationFilter);

      setLoading(true);
      try {
        const response = await fetch(
          `/api/budget-allocation?${params.toString()}`,
          {
            cache: "no-store",
            signal: options?.signal,
          },
        );
        if (!response.ok)
          throw new Error(
            `Failed to load budget allocations (${response.status})`,
          );
        const data = await response.json();
        const nextPagination = data.pagination ?? initialPagination;
        if (
          nextPagination.totalPages > 0 &&
          nextPage > nextPagination.totalPages
        ) {
          setCurrentPage(nextPagination.totalPages);
          return;
        }
        setItems(data.items ?? []);
        setPagination(nextPagination);
        setStats(data.stats ?? initialStats);
        if (Array.isArray(data.availableYears)) setYears(data.availableYears);
        setError(null);
      } catch (fetchError) {
        if (
          !(
            fetchError instanceof DOMException &&
            fetchError.name === "AbortError"
          )
        ) {
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "Failed to load budget data",
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [
      currentPage,
      initialPagination,
      initialStats,
      maxBudget,
      minBudget,
      pageSize,
      search,
      utilizationFilter,
      yearFilter,
    ],
  );

  useEffect(() => {
    if (initialized.current) {
      initialized.current = false;
      return;
    }
    const controller = new AbortController();
    void fetchData({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchData]);

  const clearFilters = () => {
    setSearch("");
    setYearFilter("");
    setMinBudget("");
    setMaxBudget("");
    setUtilizationFilter("");
    setCurrentPage(1);
  };

  const openCreate = () => {
    setEditId(null);
    setForm({
      ...emptyForm,
      province: scopedProvince || "",
      year: yearFilter || "",
    });
    setDialogOpen(true);
  };

  const openEdit = (item: BudgetItem) => {
    setEditId(item.id);
    setForm({
      province: normalizeBudgetProvince(item.province),
      year: String(item.year),
      allotted: String(item.allotted),
      ciiGia: String(item.ciiGia),
      leverageFund: String(item.leverageFund),
      dostInvested: String(item.dostInvested),
      actualUtilized: String(item.actualUtilized),
      counterpart: String(item.counterpart),
      cest2: String(item.cest2),
      others: String(item.others),
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.province || !form.year) return;
    if (Number(form.actualUtilized) > Number(form.allotted || 0)) {
      setError("Actual utilized cannot exceed allotted amount");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/budget-allocation", {
        method: editId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editId
            ? {
                id: editId,
                allotted: Number(form.allotted) || 0,
                ciiGia: Number(form.ciiGia) || 0,
                leverageFund: Number(form.leverageFund) || 0,
                dostInvested: Number(form.dostInvested) || 0,
                actualUtilized: Number(form.actualUtilized) || 0,
                counterpart: Number(form.counterpart) || 0,
                cest2: Number(form.cest2) || 0,
                others: Number(form.others) || 0,
              }
            : {
                province: form.province,
                year: form.year,
                allotted: Number(form.allotted) || 0,
                ciiGia: Number(form.ciiGia) || 0,
                leverageFund: Number(form.leverageFund) || 0,
                dostInvested: Number(form.dostInvested) || 0,
                actualUtilized: Number(form.actualUtilized) || 0,
                counterpart: Number(form.counterpart) || 0,
                cest2: Number(form.cest2) || 0,
                others: Number(form.others) || 0,
              },
        ),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Failed to save budget allocation");
      }
      toast({
        title: editId ? t("budget.toast.updated") : t("budget.toast.saved"),
        description: t("budget.toast.saveDescription"),
      });
      setDialogOpen(false);
      setForm({ ...emptyForm, province: scopedProvince || "" });
      if (!editId && currentPage !== 1) setCurrentPage(1);
      else
        await fetchData({ page: !editId ? 1 : currentPage, limit: pageSize });
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Failed to save budget allocation",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/budget-allocation?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Failed to delete budget allocation");
      }
      toast({
        title: t("budget.toast.deleted"),
        description: t("budget.toast.deleteDescription"),
      });
      if (items.length === 1 && currentPage > 1)
        setCurrentPage((page) => page - 1);
      else await fetchData();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Failed to delete budget allocation",
      );
    } finally {
      setSaving(false);
      setDeleteTarget(null);
    }
  };

  const handleImport = async (file: File) => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/budget-allocation/import", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Failed to import budget allocations");
      }

      toast({
        title: t("quarterly.toast.importCompleted"),
        description: t("budget.toast.importCompleted", {
          count: payload.imported,
          errors: payload.errors?.length || 0,
        }),
      });
      await fetchData({ page: 1, limit: pageSize });
      setCurrentPage(1);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to import budget allocations",
      );
    } finally {
      setSaving(false);
    }
  };
  const exportUrl = (() => {
    const params = new URLSearchParams({ format: "xlsx" });

    if (search) params.set("search", search);
    if (yearFilter) params.set("year", yearFilter);
    if (minBudget) params.set("minBudget", minBudget);
    if (maxBudget) params.set("maxBudget", maxBudget);
    if (utilizationFilter) params.set("utilizationRate", utilizationFilter);

    return `/api/export/budget-allocation?${params.toString()}`;
  })();
  const totals = items.reduce(
    (acc, item) => ({
      allotted: acc.allotted + item.allotted,
      invested: acc.invested + item.dostInvested,
      utilized: acc.utilized + item.actualUtilized,
      counterpart: acc.counterpart + item.counterpart,
    }),
    { allotted: 0, invested: 0, utilized: 0, counterpart: 0 },
  );

  return (
    <PageLayout
      header={{
        title: t("nav.budget"),
        description: t("budget.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" asChild>
              <a href={exportUrl} download>
                <Download className="mr-2 h-4 w-4" />
                {t("quarterly.exportExcel")}
              </a>
            </Button>
            {can(Permissions.BUDGET_MANAGE) && (
              <SpreadsheetImportDialog
                buttonLabel={t("quarterly.cest.importSpreadsheet")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("budget.import.title")}
                description={t("budget.import.description")}
                importLabel={t("budget.import.label")}
                onImport={handleImport}
                templateUrl="/import-templates/budget-allocations.csv"
              />
            )}
            {can(Permissions.BUDGET_MANAGE) && (
              <Button onClick={openCreate} size="sm" className="h-9">
                <Plus className="mr-2 h-4 w-4" />
                {t("budget.actions.add")}
              </Button>
            )}
          </div>
        ),
      }}
      kpiCards={[
        {
          title: t("budget.kpi.totalAllotted"),
          value: formatBudgetCurrency(stats.totalAllotted),
          icon: Wallet,
          ...KPI_COLORS.blue,
        },
        {
          title: t("budget.kpi.dostInvested"),
          value: formatBudgetCurrency(stats.totalInvested),
          icon: DollarSign,
          ...KPI_COLORS.emerald,
        },
        {
          title: t("budget.encodedUtilized"),
          value: formatBudgetCurrency(stats.totalUtilized),
          icon: CheckCircle,
          ...KPI_COLORS.purple,
        },
        {
          title: t("budget.kpi.totalCounterpart"),
          value: formatBudgetCurrency(stats.totalCounterpart),
          icon: PiggyBank,
          ...KPI_COLORS.orange,
        },
        {
          title: t("budget.kpi.variance"),
          value: formatVarianceDisplay(
            stats.totalAllotted,
            stats.totalUtilized,
          ),
          icon:
            stats.totalUtilized > 0 && stats.analytics.variance > 20
              ? AlertTriangle
              : CheckCircle,
          ...(stats.totalUtilized > 0 && stats.analytics.variance > 20
            ? KPI_COLORS.red
            : KPI_COLORS.green),
        },
      ]}
      kpiGridClassName="grid-cols-2 lg:grid-cols-5"
    >
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DataTableFilters
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setCurrentPage(1);
          }}
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters((open) => !open)}
          searchPlaceholder={t("budget.searchPlaceholder")}
          hasActiveFilters={Boolean(
            search || yearFilter || minBudget || maxBudget || utilizationFilter,
          )}
          onClearFilters={clearFilters}
          filterContent={
            <>
              <div>
                <Label>{t("projects.year")}</Label>
                <Select
                  value={yearFilter || "all"}
                  onValueChange={(value) => {
                    setYearFilter(value === "all" ? "" : value);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("dashboard.filters.filterByYear")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("dashboard.filters.allYears")}
                    </SelectItem>
                    {years.map((year) => (
                      <SelectItem key={year} value={String(year)}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("budget.minBudget")}</Label>
                <Input
                  type="number"
                  value={minBudget}
                  onChange={(event) => {
                    setMinBudget(event.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <div>
                <Label>{t("budget.maxBudget")}</Label>
                <Input
                  type="number"
                  value={maxBudget}
                  onChange={(event) => {
                    setMaxBudget(event.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <div>
                <Label>{t("budget.utilization")}</Label>
                <Select
                  value={utilizationFilter || "all"}
                  onValueChange={(value) => {
                    setUtilizationFilter(value === "all" ? "" : value);
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("budget.filterByUtilization")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("common.all")}</SelectItem>
                    <SelectItem value="high">
                      {t("budget.utilizationHigh")}
                    </SelectItem>
                    <SelectItem value="medium">
                      {t("budget.utilizationMedium")}
                    </SelectItem>
                    <SelectItem value="low">
                      {t("budget.utilizationLow")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          }
        />

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{t("budget.allocations")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && (
              <div className="text-sm text-muted-foreground">
                {t("budget.loadingAllocations")}
              </div>
            )}
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>{t("projects.province")}</TableHead>
                    <TableHead>{t("projects.year")}</TableHead>
                    <TableHead className="text-right">
                      {t("budget.fields.allotted")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("budget.kpi.dostInvested")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("budget.encodedUtilized")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("budget.rate")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("budget.kpi.variance")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("budget.fields.counterpart")}
                    </TableHead>
                    {can(Permissions.BUDGET_MANAGE) && (
                      <TableHead className="text-right">
                        {t("common.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableEmptyState
                      colSpan={can(Permissions.BUDGET_MANAGE) ? 9 : 8}
                      title={t("budget.emptyTitle")}
                      description={t("budget.emptyDescription")}
                    />
                  ) : (
                    items.map((item) => {
                      const hasUtilization = item.actualUtilized > 0;
                      const utilizationRate =
                        item.allotted > 0 && hasUtilization
                          ? (item.actualUtilized / item.allotted) * 100
                          : 0;
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">
                            {getBudgetProvinceLabel(item.province)}
                          </TableCell>
                          <TableCell>{item.year}</TableCell>
                          <TableCell className="text-right">
                            {formatBudgetCurrency(item.allotted)}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatBudgetCurrency(item.dostInvested)}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatBudgetCurrency(item.actualUtilized)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="text-xs font-medium">
                                {hasUtilization
                                  ? formatPercentage(utilizationRate)
                                  : t("budget.notEncoded")}
                              </span>
                              <Progress
                                value={utilizationRate}
                                className="w-16 h-1.5"
                              />
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            {formatVarianceDisplay(
                              item.allotted,
                              item.actualUtilized,
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatBudgetCurrency(item.counterpart)}
                          </TableCell>
                          {can(Permissions.BUDGET_MANAGE) && (
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => openEdit(item)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => setDeleteTarget(item)}
                                  disabled={saving}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                  {items.length > 0 && (
                    <TableRow className="bg-muted/50 font-semibold">
                      <TableCell>{t("quarterly.elcac.total")}</TableCell>
                      <TableCell />
                      <TableCell className="text-right">
                        {formatBudgetCurrency(totals.allotted)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatBudgetCurrency(totals.invested)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatBudgetCurrency(totals.utilized)}
                      </TableCell>
                      <TableCell className="text-right">
                        {totals.utilized > 0
                          ? formatPercentage(
                              totals.allotted > 0
                                ? (totals.utilized / totals.allotted) * 100
                                : 0,
                            )
                          : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatVarianceDisplay(
                          totals.allotted,
                          totals.utilized,
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatBudgetCurrency(totals.counterpart)}
                      </TableCell>
                      {can(Permissions.BUDGET_MANAGE) && <TableCell />}
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setCurrentPage}
              totalCount={pagination.total}
              pageSize={pageSize}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setCurrentPage(1);
              }}
              recordName="allocations"
            />
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {t("budget.utilization")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.rate")}
                </span>
                <Badge
                  variant={
                    stats.totalUtilized > 0
                      ? stats.analytics.utilizationRate >= 75
                        ? "default"
                        : stats.analytics.utilizationRate >= 50
                          ? "secondary"
                          : "destructive"
                      : "outline"
                  }
                >
                  {stats.totalUtilized > 0
                    ? formatPercentage(stats.analytics.utilizationRate)
                    : t("budget.notEncoded")}
                </Badge>
              </div>
              <Progress
                value={
                  stats.totalUtilized > 0 ? stats.analytics.utilizationRate : 0
                }
                className="h-2"
              />
              <div className="text-sm text-muted-foreground">
                {t("budget.trend", {
                  direction: stats.analytics.trendDirection.toUpperCase(),
                  percent: formatPercentage(
                    Math.abs(stats.analytics.trendPercentage),
                  ),
                })}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {t("budget.fundingMix")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.kpi.dostInvested")}
                </span>
                <span>
                  {formatPercentage(
                    stats.totalAllotted > 0
                      ? (stats.totalInvested / stats.totalAllotted) * 100
                      : 0,
                  )}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.fields.counterpart")}
                </span>
                <span>
                  {formatPercentage(
                    stats.totalAllotted > 0
                      ? (stats.totalCounterpart / stats.totalAllotted) * 100
                      : 0,
                  )}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.leverageRatio")}
                </span>
                <span>{formatPercentage(stats.analytics.leverageRatio)}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">{t("budget.coverage")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.filteredAllocations")}
                </span>
                <span>{stats.totalItems}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.currentPage")}
                </span>
                <span>{items.length}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">
                  {t("budget.kpi.variance")}
                </span>
                <span>
                  {formatVarianceDisplay(
                    stats.totalAllotted,
                    stats.totalUtilized,
                  )}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editId
                  ? t("budget.editAllocation")
                  : t("budget.addAllocation")}
              </DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>{t("projects.province")}</Label>
                <Select
                  value={form.province}
                  onValueChange={(value) =>
                    setForm((previous) => ({ ...previous, province: value }))
                  }
                  disabled={Boolean(editId) || Boolean(scopedProvince)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("fundUtil.chooseProvince")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(scopedProvince ? [scopedProvince] : provinces).map(
                      (province) => (
                        <SelectItem key={province} value={province}>
                          {provinceLabels[province] || province}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>{t("projects.year")}</Label>
                <Input
                  type="number"
                  value={form.year}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      year: event.target.value,
                    }))
                  }
                  disabled={Boolean(editId)}
                />
              </div>
              {(
                [
                  "allotted",
                  "ciiGia",
                  "leverageFund",
                  "dostInvested",
                  "actualUtilized",
                  "counterpart",
                  "cest2",
                  "others",
                ] as const
              ).map((field) => (
                <div key={field} className="grid gap-2">
                  <Label>{t(`budget.fields.${field}`)}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form[field]}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        [field]: event.target.value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving
                  ? t("quarterly.config.saving")
                  : editId
                    ? t("common.save")
                    : t("common.save")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog
          open={!!deleteTarget}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{t("budget.deleteAllocation")}</DialogTitle>
              <DialogDescription>
                {t("budget.deleteConfirm", {
                  province: deleteTarget
                    ? getBudgetProvinceLabel(deleteTarget.province)
                    : "",
                  year: deleteTarget?.year ?? "",
                })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={saving}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleDelete}
                disabled={saving}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {saving ? t("quarterly.deleting") : t("common.delete")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PageLayout>
  );
}
