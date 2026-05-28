"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Calculator,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Pencil,
  PieChart,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { provinceLabels } from "@/lib/types";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { TableEmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { useTranslation } from "@/hooks/use-translation";

interface FundUtilization {
  id: string;
  province: string;
  year: number;
  fundSource: string;
  projectTitle?: string | null;
  implementingOffice?: string | null;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActualPS: number;
  totalActualMOOE: number;
  totalActualCO: number;
  utilizationRate: number;
  status: string;
}

interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

interface StatsData {
  totalRecords: number;
  totalAllotment: number;
  totalActual: number;
  totalBalance: number;
  avgUtilization: number;
  totalPS: number;
  totalMOOE: number;
  totalCO: number;
}

interface ProvinceSummaryRow {
  province: string;
  totalAllotment: number;
  totalPlannedPS: number;
  totalPlannedMOOE: number;
  totalPlannedCO: number;
  totalActual: number;
  totalBalance: number;
  utilizationRate: number;
}

interface Props {
  initialItems: FundUtilization[];
  initialPagination: PaginationData;
  initialStats: StatsData;
  initialProvinceSummary: ProvinceSummaryRow[];
  canManage: boolean;
  provinces: string[];
  yearOptions: number[];
  userProvince?: string;
}

const currentYear = new Date().getFullYear();

export function FundUtilizationClient({
  initialItems,
  initialPagination,
  initialStats,
  initialProvinceSummary,
  canManage,
  provinces,
  yearOptions,
  userProvince,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [items, setItems] = useState(initialItems);
  const [pagination, setPagination] = useState(initialPagination);
  const [stats, setStats] = useState(initialStats);
  const [provinceSummary, setProvinceSummary] = useState(
    initialProvinceSummary,
  );
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [provinceFilter, setProvinceFilter] = useState<string>(
    userProvince || "all",
  );
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.limit);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<FundUtilization | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "xlsx" | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    province: userProvince || "",
    year: currentYear.toString(),
    fundSource: "CEST",
    projectTitle: "",
    implementingOffice: "",
  });
  const initialized = useRef(true);

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);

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
      if (yearFilter !== "all") params.set("year", yearFilter);
      if (userProvince) params.set("province", userProvince);
      else if (provinceFilter !== "all") params.set("province", provinceFilter);

      setLoading(true);
      try {
        const response = await fetch(
          `/api/fund-utilization?${params.toString()}`,
          {
            cache: "no-store",
            signal: options?.signal,
          },
        );
        if (!response.ok)
          throw new Error(
            `Failed to load fund utilization records (${response.status})`,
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
        setProvinceSummary(data.provinceSummary ?? []);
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
              : t("fundUtil.createFailed"),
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
      pageSize,
      provinceFilter,
      search,
      t,
      userProvince,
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

  const handleCreate = async () => {
    if (!formData.province || !formData.year) {
      toast({
        title: t("common.unexpectedError"),
        description: t("fundUtil.provinceYearRequired"),
        variant: "destructive",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/fund-utilization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          year: Number.parseInt(formData.year, 10),
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t("fundUtil.createFailed"));
      }
      const item = await response.json();
      toast({
        title: t("common.save"),
        description: t("fundUtil.createSuccess"),
      });
      setIsCreateOpen(false);
      router.push(`/fund-utilization/${item.id}`);
    } catch (createError) {
      toast({
        title: t("common.unexpectedError"),
        description:
          createError instanceof Error
            ? createError.message
            : t("fundUtil.createFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedItem) return;
    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/fund-utilization?id=${selectedItem.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error(t("fundUtil.deleteFailed"));
      toast({
        title: t("common.delete"),
        description: t("fundUtil.deleteSuccess"),
      });
      setIsDeleteOpen(false);
      setSelectedItem(null);
      if (items.length === 1 && currentPage > 1)
        setCurrentPage((page) => page - 1);
      else await fetchData();
    } catch {
      toast({
        title: t("common.unexpectedError"),
        description: t("fundUtil.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExport = async (format: "pdf" | "xlsx") => {
    try {
      setExportingFormat(format);
      const params = new URLSearchParams();
      params.set(
        "year",
        yearFilter !== "all" ? yearFilter : String(currentYear),
      );
      params.set("format", format);
      if (search) params.set("search", search);
      if (userProvince) params.set("province", userProvince);
      else if (provinceFilter !== "all") params.set("province", provinceFilter);

      const response = await fetch(
        `/api/fund-utilization/export/summary?${params.toString()}`,
      );
      if (!response.ok)
        throw new Error(
          `${t("fundUtil.exportFailed")} ${format === "xlsx" ? "Excel" : "PDF"}`,
        );
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `Fund_Utilization_Summary_FY${params.get("year")}.${format === "xlsx" ? "xlsx" : "pdf"}`;
      document.body.appendChild(anchor);
      anchor.click();
      window.URL.revokeObjectURL(url);
      anchor.remove();
    } catch (exportError) {
      toast({
        title: t("fundUtil.exportFailed"),
        description:
          exportError instanceof Error
            ? exportError.message
            : t("fundUtil.exportError"),
        variant: "destructive",
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleImport = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/fund-utilization/import", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t("fundUtil.importFailed"));
      }

      const result = await response.json();
      toast({
        title: t("fundUtil.importCompleted"),
        description: t("fundUtil.importSummary", {
          count: result.imported,
          errors: result.errors?.length || 0,
        }),
      });
      await fetchData({ page: currentPage, limit: pageSize });
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("fundUtil.importFailed"),
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return <Badge variant="default">{t("fundUtil.status.approved")}</Badge>;
      case "SUBMITTED":
        return (
          <Badge variant="outline">{t("fundUtil.status.submitted")}</Badge>
        );
      default:
        return <Badge variant="secondary">{t("fundUtil.status.draft")}</Badge>;
    }
  };

  const getUtilizationBadge = (rate: number) => {
    if (rate >= 90) return <Badge variant="default">{rate.toFixed(1)}%</Badge>;
    if (rate >= 70)
      return <Badge variant="secondary">{rate.toFixed(1)}%</Badge>;
    if (rate >= 50) return <Badge variant="outline">{rate.toFixed(1)}%</Badge>;
    return <Badge variant="destructive">{rate.toFixed(1)}%</Badge>;
  };

  return (
    <PageLayout
      header={{
        title: t("nav.fundUtilization"),
        description: t("fundUtil.description"),
        actions: (
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => handleExport("pdf")}
              disabled={Boolean(exportingFormat)}
            >
              <Download className="mr-2 h-4 w-4" />
              {exportingFormat === "pdf"
                ? t("fundUtil.exporting")
                : t("fundUtil.exportPdf")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => handleExport("xlsx")}
              disabled={Boolean(exportingFormat)}
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" />
              {exportingFormat === "xlsx"
                ? t("fundUtil.exporting")
                : t("fundUtil.exportExcel")}
            </Button>
            {canManage && (
              <SpreadsheetImportDialog
                buttonLabel={t("fundUtil.importSpreadsheet")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("fundUtil.importTitle")}
                description={t("fundUtil.importDescription")}
                importLabel={t("fundUtil.importLabel")}
                onImport={handleImport}
                templateUrl="/import-templates/fund-utilization.csv"
              />
            )}
            {canManage && (
              <Button
                onClick={() => setIsCreateOpen(true)}
                size="sm"
                className="h-9"
              >
                <Plus className="mr-2 h-4 w-4" />
                {t("fundUtil.newRecord")}
              </Button>
            )}
          </div>
        ),
      }}
      kpiCards={[
        {
          title: t("fundUtil.totalRecords"),
          value: stats.totalRecords,
          icon: FileText,
          ...KPI_COLORS.total,
        },
        {
          title: t("fundUtil.totalAllotment"),
          value: formatCurrency(stats.totalAllotment),
          icon: Wallet,
          ...KPI_COLORS.emerald,
        },
        {
          title: t("fundUtil.totalUtilized"),
          value: formatCurrency(stats.totalActual),
          icon: Calculator,
          ...KPI_COLORS.blue,
        },
        {
          title: t("fundUtil.balance"),
          value: formatCurrency(stats.totalBalance),
          icon: Wallet,
          ...KPI_COLORS.slate,
        },
        {
          title: t("fundUtil.avgUtilizationRate"),
          value: `${stats.avgUtilization.toFixed(1)}%`,
          icon: stats.avgUtilization >= 70 ? TrendingUp : TrendingDown,
          ...(stats.avgUtilization >= 70 ? KPI_COLORS.green : KPI_COLORS.red),
        },
        {
          title: t("fundUtil.personalServices"),
          value: formatCurrency(stats.totalPS),
          icon: Building2,
          ...KPI_COLORS.cyan,
        },
        {
          title: "MOOE",
          value: formatCurrency(stats.totalMOOE),
          icon: PieChart,
          ...KPI_COLORS.purple,
        },
        {
          title: t("fundUtil.capitalOutlay"),
          value: formatCurrency(stats.totalCO),
          icon: Wallet,
          ...KPI_COLORS.orange,
        },
      ]}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4 lg:grid-cols-8"
    >
      <div className="space-y-4">
        {error && <div className="text-sm text-destructive">{error}</div>}
        <DataTableFilters
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setCurrentPage(1);
          }}
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters((open) => !open)}
          searchPlaceholder={t("fundUtil.searchPlaceholder")}
          hasActiveFilters={Boolean(
            search ||
              yearFilter !== "all" ||
              (userProvince ? false : provinceFilter !== "all"),
          )}
          onClearFilters={() => {
            setSearch("");
            setYearFilter("all");
            setProvinceFilter(userProvince || "all");
            setCurrentPage(1);
          }}
          filterContent={
            <>
              <FilterField label={t("projects.year")}>
                <Select
                  value={yearFilter}
                  onValueChange={(value) => {
                    setYearFilter(value);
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
                    {yearOptions.map((year) => (
                      <SelectItem key={year} value={year.toString()}>
                        {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
              <FilterField label={t("projects.province")}>
                <Select
                  value={userProvince || provinceFilter}
                  onValueChange={(value) => {
                    if (userProvince) return;
                    setProvinceFilter(value);
                    setCurrentPage(1);
                  }}
                  disabled={Boolean(userProvince)}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("dashboard.filters.filterByProvince")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("dashboard.filters.allProvinces")}
                    </SelectItem>
                    {provinces.map((province) => (
                      <SelectItem key={province} value={province}>
                        {provinceLabels[province] || province}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
            </>
          }
        />

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">
              {t("fundUtil.cashProgrammingRecords")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && (
              <div className="text-sm text-muted-foreground">
                {t("fundUtil.loadingRecords")}
              </div>
            )}
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead>{t("projects.province")}</TableHead>
                    <TableHead>{t("projects.year")}</TableHead>
                    <TableHead>{t("fundUtil.fundSource")}</TableHead>
                    <TableHead className="text-right">
                      {t("fundUtil.totalAllotment")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("fundUtil.utilized")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("fundUtil.balance")}
                    </TableHead>
                    <TableHead className="text-center">
                      {t("fundUtil.rate")}
                    </TableHead>
                    <TableHead>{t("common.status")}</TableHead>
                    <TableHead className="text-right">
                      {t("common.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableEmptyState
                      colSpan={9}
                      title={t("fundUtil.noRecords")}
                      description={
                        canManage
                          ? t("fundUtil.noRecordsCreate")
                          : t("fundUtil.noRecordsFiltered")
                      }
                    />
                  ) : (
                    items.map((item) => (
                      <TableRow key={item.id} className="hover:bg-muted/30">
                        <TableCell className="font-medium">
                          {provinceLabels[item.province] || item.province}
                        </TableCell>
                        <TableCell>{item.year}</TableCell>
                        <TableCell>{item.fundSource}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(item.totalAllotment)}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(
                            item.totalActualPS +
                              item.totalActualMOOE +
                              item.totalActualCO,
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(
                            item.totalAllotment -
                              (item.totalActualPS +
                                item.totalActualMOOE +
                                item.totalActualCO),
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {getUtilizationBadge(item.utilizationRate)}
                        </TableCell>
                        <TableCell>{getStatusBadge(item.status)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 action-icon-button"
                              onClick={() =>
                                router.push(`/fund-utilization/${item.id}`)
                              }
                              aria-label={t("fundUtil.viewDetails")}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 action-icon-button"
                                onClick={() =>
                                  router.push(`/fund-utilization/${item.id}`)
                                }
                                aria-label={t("fundUtil.editCashProgram")}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 action-icon-button-delete"
                                onClick={() => {
                                  setSelectedItem(item);
                                  setIsDeleteOpen(true);
                                }}
                                aria-label={t("fundUtil.deleteRecord")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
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
              recordName={t("fundUtil.records")}
            />
          </CardContent>
        </Card>

        {provinceSummary.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">
                {t("fundUtil.provinceSummary")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto">
                <table className="w-max min-w-full table-auto text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="break-words p-2 text-left font-semibold sm:p-3">
                        {t("projects.province")}
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        {t("fundUtil.allotment")}
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        PS
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        MOOE
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        CO
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        {t("fundUtil.utilized")}
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        {t("fundUtil.balance")}
                      </th>
                      <th className="break-words p-2 text-right font-semibold sm:p-3">
                        {t("fundUtil.rate")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {provinceSummary.map((item) => (
                      <tr
                        key={item.province}
                        className="border-b last:border-0 hover:bg-muted/30"
                      >
                        <td className="break-words p-2 font-medium sm:p-3">
                          {provinceLabels[item.province] || item.province}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalAllotment)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalPlannedPS)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalPlannedMOOE)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalPlannedCO)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalActual)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          {formatCurrency(item.totalBalance)}
                        </td>
                        <td className="break-words p-2 text-right sm:p-3">
                          <span
                            className={cn(
                              "font-semibold",
                              item.utilizationRate >= 90
                                ? "text-green-600 dark:text-green-400"
                                : item.utilizationRate >= 70
                                  ? "text-yellow-600 dark:text-yellow-400"
                                  : item.utilizationRate >= 50
                                    ? "text-orange-600 dark:text-orange-400"
                                    : "text-red-600 dark:text-red-400",
                            )}
                          >
                            {item.utilizationRate.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("fundUtil.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("fundUtil.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="province">{t("projects.province")}</Label>
              <Select
                value={formData.province}
                onValueChange={(value) =>
                  setFormData({ ...formData, province: value })
                }
                disabled={Boolean(userProvince)}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("fundUtil.chooseProvince")} />
                </SelectTrigger>
                <SelectContent>
                  {provinces.map((province) => (
                    <SelectItem key={province} value={province}>
                      {provinceLabels[province] || province}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="year">{t("projects.year")}</Label>
              <Select
                value={formData.year}
                onValueChange={(value) =>
                  setFormData({ ...formData, year: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("fundUtil.chooseYear")} />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((year) => (
                    <SelectItem key={year} value={year.toString()}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fundSource">{t("fundUtil.fundSource")}</Label>
              <Select
                value={formData.fundSource}
                onValueChange={(value) =>
                  setFormData({ ...formData, fundSource: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CEST">CEST</SelectItem>
                  <SelectItem value="CEST_IM">CEST IM</SelectItem>
                  <SelectItem value="OTHER">{t("common.other")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="projectTitle">
                {t("fundUtil.projectTitleOptional")}
              </Label>
              <Input
                id="projectTitle"
                value={formData.projectTitle}
                onChange={(event) =>
                  setFormData({ ...formData, projectTitle: event.target.value })
                }
                placeholder={t("fundUtil.projectTitlePlaceholder")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="implementingOffice">
                {t("fundUtil.implementingOfficeOptional")}
              </Label>
              <Input
                id="implementingOffice"
                value={formData.implementingOffice}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    implementingOffice: event.target.value,
                  })
                }
                placeholder={t("fundUtil.implementingOfficePlaceholder")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting
                ? t("fundUtil.creating")
                : t("fundUtil.createContinue")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("fundUtil.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("fundUtil.deleteDescription", {
                province:
                  provinceLabels[selectedItem?.province || ""] ||
                  selectedItem?.province ||
                  "",
                year: selectedItem?.year || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isSubmitting}
            >
              {isSubmitting ? t("fundUtil.deleting") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}
