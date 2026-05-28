"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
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
import {
  provinces,
  projectStatuses,
  liquidationStatuses,
  donationStatuses,
  provinceLabels,
} from "@/lib/types";
import {
  Plus,
  MapPin,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FolderOpen,
  Activity,
  CheckCircle2,
  FileWarning,
  Eye,
  Pencil,
  Trash2,
  Download,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { TableEmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/hooks/use-translation";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { BulkActions } from "@/components/projects/bulk-actions";
import { useToast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { stripHtml } from "@/lib/plain-text";
import {
  BENEFICIARY_TYPE_FILTERS,
  CEST_ENTRY_POINT_FILTERS,
} from "@/lib/project-analytics-filters";

interface Project {
  id: string;
  cestCode: string;
  title: string;
  province: string;
  year: number;
  projectLeader: string;
  secondaryProjectLeader: string | null;
  status: string;
  liquidationStatus: string;
  donationStatus: string;
  firstSemestralDeadline: string | null;
  secondSemestralDeadline: string | null;
  semestralDeadline: string | null;
  latitude: number | null;
  longitude: number | null;
  isDraft: boolean;
  updatedAt: string;
}

interface ProjectListClientProps {
  projects: Project[];
  totalCount: number;
  ongoingCount: number;
  completedCount: number;
  draftsCount: number;
  missingGeoCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  role: string;
  searchParams: Record<string, string | undefined>;
  availableYears: number[];
}

const statusVariant: Record<
  string,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ONGOING: "default",
  COMPLETED: "secondary",
  SUSPENDED: "outline",
  TERMINATED: "destructive",
};

const truncateTitle = (title: string) => {
  const plainText = stripHtml(title);
  const componentIndex = plainText.indexOf(" Component");
  if (componentIndex !== -1) {
    return plainText.substring(0, componentIndex);
  }
  return plainText;
};

export function ProjectListClient({
  projects,
  totalCount,
  ongoingCount,
  completedCount,
  draftsCount,
  missingGeoCount,
  totalPages,
  currentPage,
  pageSize,
  role: _role,
  searchParams,
  availableYears,
}: ProjectListClientProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { can } = usePermissions();
  const { toast } = useToast();
  const [search, setSearch] = useState(searchParams.search || "");
  const [showFilters, setShowFilters] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState({
    cestCode: true,
    title: true,
    province: true,
    year: true,
    projectLeader: true,
    status: true,
    firstSem: true,
    secondSem: true,
    liquidationStatus: true,
    donationStatus: true,
    geo: false,
  });

  const canCreate = can(Permissions.PROJECT_CREATE);
  const canEdit = can(Permissions.PROJECT_EDIT);
  const canDelete = can(Permissions.PROJECT_DELETE);
  const currentPageProjectIds = useMemo(
    () => projects.map((project) => project.id),
    [projects],
  );
  const selectedProjects = useMemo(
    () => projects.filter((project) => selectedIds.includes(project.id)),
    [projects, selectedIds],
  );
  const selectedOnPageCount = currentPageProjectIds.filter((id) =>
    selectedIds.includes(id),
  ).length;
  const allOnPageSelected =
    currentPageProjectIds.length > 0 &&
    currentPageProjectIds.every((id) => selectedIds.includes(id));

  useEffect(() => {
    setSelectedIds((prev) =>
      prev.filter((id) => currentPageProjectIds.includes(id)),
    );
  }, [currentPageProjectIds]);

  const toggleCol = (col: string) => {
    setVisibleCols((prev) => ({
      ...prev,
      [col]: !prev[col as keyof typeof visibleCols],
    }));
  };

  const toggleProjectSelection = (projectId: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked
        ? Array.from(new Set([...prev, projectId]))
        : prev.filter((id) => id !== projectId),
    );
  };

  const toggleSelectAllOnPage = (checked: boolean) => {
    setSelectedIds((prev) =>
      checked
        ? Array.from(new Set([...prev, ...currentPageProjectIds]))
        : prev.filter((id) => !currentPageProjectIds.includes(id)),
    );
  };

  const buildUrl = (params: Record<string, string>) => {
    const sp = new URLSearchParams();
    const merged = { ...searchParams, ...params };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && v !== "") sp.set(k, v);
    });
    return `/projects?${sp.toString()}`;
  };

  const handleSearch = (value?: string) => {
    router.push(buildUrl({ search: value ?? search, page: "1" }));
  };

  const handleFilterChange = (key: string, value: string) => {
    router.push(buildUrl({ [key]: value, page: "1" }));
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${deleteId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        let message = t("projects.deleteFailed");
        try {
          const payload = await res.json();
          message = payload.message || message;
        } catch {}

        toast({
          title: t("projects.deleteFailed"),
          description: message,
          variant: "destructive",
        });
        return;
      }

      toast({
        title: t("projects.deleted"),
        description: t("projects.deletedDescription"),
      });
      router.refresh();
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const handleImport = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/projects/import", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || t("projects.importFailed"));
      }

      const result = await response.json();
      toast({
        title: t("projects.importCompleted"),
        description: t("projects.importSummary", {
          count: result.imported,
          errors: result.errors?.length || 0,
        }),
      });
      router.refresh();
    } catch (error) {
      toast({
        title:
          error instanceof Error ? error.message : t("projects.importFailed"),
        variant: "destructive",
      });
    }
  };

  const handlePageSizeChange = (newPageSize: number) => {
    router.push(buildUrl({ pageSize: newPageSize.toString(), page: "1" }));
  };

  const handleSort = (field: string) => {
    const currentSort = searchParams.sort || "cestCode";
    const currentOrder = searchParams.sort ? searchParams.order : "desc";

    const newOrder =
      currentSort === field && currentOrder !== "asc" ? "asc" : "desc";
    router.push(buildUrl({ sort: field, order: newOrder }));
  };

  const SortIcon = ({ field }: { field: string }) => {
    const currentSort = searchParams.sort || "cestCode";

    if (currentSort !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;

    const currentOrder = searchParams.sort ? searchParams.order : "desc";
    return currentOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const translateStatusValue = (status: string) => {
    const keyMap: Record<string, string> = {
      ONGOING: "projects.status.ongoing",
      COMPLETED: "projects.status.completed",
      SUSPENDED: "projects.status.suspended",
      TERMINATED: "projects.status.terminated",
      CLEARED: "projects.status.cleared",
      FULLY_LIQUIDATED: "projects.status.fullyLiquidated",
      PARTIALLY_LIQUIDATED: "projects.status.partiallyLiquidated",
      FOR_LIQUIDATION: "projects.status.forLiquidation",
      UNLIQUIDATED: "projects.status.unliquidated",
      DONATED: "projects.status.donated",
      FOR_DONATION: "projects.status.forDonation",
      NOT_APPLICABLE: "projects.status.notApplicable",
    };

    return keyMap[status] ? t(keyMap[status]) : status.replace(/_/g, " ");
  };

  const visibleColumnCount = Object.values(visibleCols).filter(Boolean).length;
  const colSpan = visibleColumnCount + 2; // +1 for selection and +1 for Actions column

  const kpiCards = [
    {
      title: t("dashboard.totalProjects"),
      value: totalCount,
      icon: FolderOpen,
      ...KPI_COLORS.total,
    },
    {
      title: t("projects.ongoing"),
      value: ongoingCount,
      icon: Activity,
      ...KPI_COLORS.green,
    },
    {
      title: t("projects.completedCleared"),
      value: completedCount,
      icon: CheckCircle2,
      ...KPI_COLORS.blue,
    },
    {
      title: t("projects.drafts"),
      value: draftsCount,
      icon: FileWarning,
      ...KPI_COLORS.warning,
    },
    {
      title: t("projects.missingGeoTag"),
      value: missingGeoCount,
      icon: MapPin,
      ...KPI_COLORS.error,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("nav.projects"),
        description: t("projects.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild size="sm" className="h-9">
              <a
                href={`/api/export/projects?format=xlsx${searchParams.province ? `&province=${searchParams.province}` : ""}${searchParams.year ? `&year=${searchParams.year}` : ""}`}
                download
              >
                <Download className="mr-2 h-4 w-4" />
                {t("projects.exportExcel")}
              </a>
            </Button>
            {canCreate && (
              <SpreadsheetImportDialog
                buttonClassName="h-9"
                buttonLabel={t("projects.importSpreadsheet")}
                buttonSize="sm"
                title={t("projects.importTitle")}
                description={t("projects.importDescription")}
                importLabel={t("projects.importLabel")}
                onImport={handleImport}
                templateUrl="/import-templates/projects.csv"
              />
            )}
            {canCreate && (
              <Button asChild size="sm" className="h-9">
                <Link href="/projects/new">
                  <Plus className="mr-2 h-4 w-4" />
                  {t("projects.addProject")}
                </Link>
              </Button>
            )}
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      kpiCards={kpiCards.map((kpi) => ({
        title: kpi.title,
        value: kpi.value,
        icon: kpi.icon,
        color: kpi.color,
        bg: kpi.bg,
      }))}
    >
      <DataTableFilters
        search={search}
        onSearchChange={setSearch}
        onSearch={handleSearch}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        visibleColumns={visibleCols}
        onToggleColumn={toggleCol}
        columnLabels={{
          cestCode: t("projects.cestCode"),
          title: t("projects.projectName"),
          province: t("projects.province"),
          year: t("projects.year"),
          projectLeader: t("projects.projectLeader"),
          status: t("common.status"),
          firstSem: t("projects.firstSem"),
          secondSem: t("projects.secondSem"),
          liquidationStatus: t("liquidation.status"),
          donationStatus: t("projects.donationStatus"),
          geo: t("projects.geo"),
        }}
        searchPlaceholder={t("projects.searchPlaceholder")}
        extraActions={
          selectedIds.length > 0 ? (
            <BulkActions
              selectedIds={selectedIds}
              selectedProjects={selectedProjects}
              onSelectionChange={setSelectedIds}
              onRefresh={() => router.refresh()}
              role={_role}
            />
          ) : undefined
        }
        hasActiveFilters={Boolean(
          searchParams.province ||
            searchParams.year ||
            searchParams.status ||
            searchParams.liquidationStatus ||
            searchParams.donationStatus ||
            searchParams.fundSource ||
            searchParams.cestEntryPoint ||
            searchParams.beneficiaryType,
        )}
        onClearFilters={() =>
          router.push(
            buildUrl({
              province: "",
              year: "",
              status: "",
              liquidationStatus: "",
              donationStatus: "",
              fundSource: "",
              cestEntryPoint: "",
              beneficiaryType: "",
              page: "1",
            }),
          )
        }
        filterContent={
          <>
            <FilterField label={t("projects.province")}>
              <Select
                value={searchParams.province || "all"}
                onValueChange={(v) =>
                  handleFilterChange("province", v === "all" ? "" : v)
                }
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
                  {provinces.map((p) => (
                    <SelectItem key={p} value={p}>
                      {provinceLabels[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.year")}>
              <Select
                value={searchParams.year || "all"}
                onValueChange={(v) =>
                  handleFilterChange("year", v === "all" ? "" : v)
                }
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
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={y.toString()}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("common.status")}>
              <Select
                value={searchParams.status || "all"}
                onValueChange={(v) =>
                  handleFilterChange("status", v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByStatus")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allStatuses")}
                  </SelectItem>
                  {projectStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {translateStatusValue(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("liquidation.status")}>
              <Select
                value={searchParams.liquidationStatus || "all"}
                onValueChange={(v) =>
                  handleFilterChange("liquidationStatus", v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByLiquidation")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allLiquidation")}
                  </SelectItem>
                  {liquidationStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {translateStatusValue(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.donationStatus")}>
              <Select
                value={searchParams.donationStatus || "all"}
                onValueChange={(v) =>
                  handleFilterChange("donationStatus", v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByDonation")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allDonation")}
                  </SelectItem>
                  {donationStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {translateStatusValue(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.filters.fundSource")}>
              <Input
                placeholder={t("projects.filters.fundSource")}
                defaultValue={searchParams.fundSource || ""}
                onKeyDown={(e) => {
                  if (e.key === "Enter")
                    handleFilterChange(
                      "fundSource",
                      (e.target as HTMLInputElement).value,
                    );
                }}
              />
            </FilterField>

            <FilterField label={t("projects.filters.cestEntryPoint")}>
              <Select
                value={searchParams.cestEntryPoint || "all"}
                onValueChange={(v) =>
                  handleFilterChange("cestEntryPoint", v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByCestEntryPoint")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allCestEntryPoints")}
                  </SelectItem>
                  {CEST_ENTRY_POINT_FILTERS.map((entryPoint) => (
                    <SelectItem key={entryPoint.value} value={entryPoint.value}>
                      {entryPoint.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>

            <FilterField label={t("projects.filters.beneficiaryType")}>
              <Select
                value={searchParams.beneficiaryType || "all"}
                onValueChange={(v) =>
                  handleFilterChange("beneficiaryType", v === "all" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("projects.filters.filterByBeneficiaryType")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("projects.filters.allBeneficiaryTypes")}
                  </SelectItem>
                  {BENEFICIARY_TYPE_FILTERS.map((beneficiaryType) => (
                    <SelectItem
                      key={beneficiaryType.value}
                      value={beneficiaryType.value}
                    >
                      {beneficiaryType.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
          </>
        }
      />

      <DataTableCard>
        <div className="w-full overflow-x-auto">
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_td]:py-2 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={
                      allOnPageSelected
                        ? true
                        : selectedOnPageCount > 0
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={(checked) =>
                      toggleSelectAllOnPage(checked === true)
                    }
                    aria-label={t("projects.selectAllOnPage")}
                  />
                </TableHead>
                {visibleCols.cestCode && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("cestCode")}
                  >
                    {t("projects.cestCode")} <SortIcon field="cestCode" />
                  </TableHead>
                )}
                {visibleCols.title && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("title")}
                  >
                    {t("projects.projectName")} <SortIcon field="title" />
                  </TableHead>
                )}
                {visibleCols.province && (
                  <TableHead
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("province")}
                  >
                    {t("projects.province")} <SortIcon field="province" />
                  </TableHead>
                )}
                {visibleCols.year && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("year")}
                  >
                    {t("projects.year")} <SortIcon field="year" />
                  </TableHead>
                )}
                {visibleCols.projectLeader && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("projectLeader")}
                  >
                    {t("projects.projectLeader")}{" "}
                    <SortIcon field="projectLeader" />
                  </TableHead>
                )}
                {visibleCols.status && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("status")}
                  >
                    {t("common.status")} <SortIcon field="status" />
                  </TableHead>
                )}
                {visibleCols.firstSem && (
                  <TableHead className="whitespace-nowrap">
                    {t("projects.firstSem")}
                  </TableHead>
                )}
                {visibleCols.secondSem && (
                  <TableHead className="whitespace-nowrap">
                    {t("projects.secondSem")}
                  </TableHead>
                )}
                {visibleCols.liquidationStatus && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("liquidationStatus")}
                  >
                    {t("liquidation.status")}{" "}
                    <SortIcon field="liquidationStatus" />
                  </TableHead>
                )}
                {visibleCols.donationStatus && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("donationStatus")}
                  >
                    {t("projects.donationStatus")}{" "}
                    <SortIcon field="donationStatus" />
                  </TableHead>
                )}
                {visibleCols.geo && <TableHead>{t("projects.geo")}</TableHead>}
                <TableHead>{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.length === 0 && (
                <TableEmptyState
                  colSpan={colSpan}
                  title={t("projects.noProjects")}
                  description={t("projects.emptyDescription")}
                />
              )}
              {projects.map((project) => (
                <TableRow
                  key={project.id}
                  className={project.isDraft ? "opacity-60" : ""}
                >
                  <TableCell className="w-10">
                    <Checkbox
                      checked={selectedIds.includes(project.id)}
                      onCheckedChange={(checked) =>
                        toggleProjectSelection(project.id, checked === true)
                      }
                      aria-label={t("projects.selectProject", {
                        code: project.cestCode,
                      })}
                    />
                  </TableCell>
                  {visibleCols.cestCode && (
                    <TableCell className="font-medium whitespace-nowrap">
                      {project.cestCode}
                      {project.isDraft && (
                        <Badge variant="outline" className="ml-2 text-xs">
                          {t("projects.status.draft")}
                        </Badge>
                      )}
                    </TableCell>
                  )}
                  {visibleCols.title && (
                    <TableCell className="max-w-[200px] sm:max-w-[250px] truncate">
                      {truncateTitle(project.title)}
                    </TableCell>
                  )}
                  {visibleCols.province && (
                    <TableCell className="whitespace-nowrap">
                      {provinceLabels[project.province]}
                    </TableCell>
                  )}
                  {visibleCols.year && <TableCell>{project.year}</TableCell>}
                  {visibleCols.projectLeader && (
                    <TableCell className="max-w-[150px] sm:max-w-[180px]">
                      <div className="space-y-0.5">
                        <div className="truncate">{project.projectLeader}</div>
                        {project.secondaryProjectLeader && (
                          <div className="truncate text-muted-foreground">
                            {project.secondaryProjectLeader}
                          </div>
                        )}
                      </div>
                    </TableCell>
                  )}
                  {visibleCols.status && (
                    <TableCell>
                      <Badge
                        variant={statusVariant[project.status] || "outline"}
                      >
                        {translateStatusValue(project.status)}
                      </Badge>
                    </TableCell>
                  )}
                  {visibleCols.firstSem && (
                    <TableCell className="text-xs whitespace-nowrap">
                      {project.firstSemestralDeadline || "-"}
                    </TableCell>
                  )}
                  {visibleCols.secondSem && (
                    <TableCell className="text-xs whitespace-nowrap">
                      {project.secondSemestralDeadline || "-"}
                    </TableCell>
                  )}
                  {visibleCols.liquidationStatus && (
                    <TableCell className="text-xs whitespace-nowrap">
                      {translateStatusValue(project.liquidationStatus)}
                    </TableCell>
                  )}
                  {visibleCols.donationStatus && (
                    <TableCell className="text-xs whitespace-nowrap">
                      {translateStatusValue(project.donationStatus)}
                    </TableCell>
                  )}
                  {visibleCols.geo && (
                    <TableCell>
                      {project.latitude && project.longitude ? (
                        <MapPin className="h-4 w-4 text-green-500" />
                      ) : (
                        <MapPin className="h-4 w-4 text-muted-foreground/30" />
                      )}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    <div className="flex gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                        asChild
                      >
                        <Link href={`/projects/${project.id}`}>
                          <span className="sr-only">{t("common.view")}</span>
                          <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Link>
                      </Button>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                          asChild
                        >
                          <Link href={`/projects/${project.id}/edit`}>
                            <span className="sr-only">{t("common.edit")}</span>
                            <Pencil className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          </Link>
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button-delete"
                          onClick={() => setDeleteId(project.id)}
                          aria-label={t("common.delete")}
                        >
                          <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                        </Button>
                      )}
                      {project.latitude && project.longitude && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7"
                          asChild
                        >
                          <Link
                            href={`/map?lat=${project.latitude}&lng=${project.longitude}`}
                          >
                            <span className="sr-only">
                              {t("projects.viewOnMap")}
                            </span>
                            <MapPin className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) =>
            router.push(buildUrl({ page: page.toString() }))
          }
          totalCount={totalCount}
          pageSize={pageSize}
          onPageSizeChange={handlePageSizeChange}
          recordName={t("projects.records")}
        />
      </DataTableCard>

      <Dialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("projects.delete")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("projects.deleteConfirm")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("common.loading") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
