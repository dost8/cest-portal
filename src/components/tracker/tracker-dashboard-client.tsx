"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
// Using Dialog (same as projects) for consistent delete modal UI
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
import { Textarea } from "@/components/ui/textarea";
import {
  Plus,
  Eye,
  QrCode,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  Download,
  Printer,
  CheckCircle2,
  ArrowUpCircle,
  Clock,
  Files,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeaderSkeleton,
  KpiGridSkeleton,
  ToolbarSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { toPng } from "html-to-image";
import { QrScanner } from "./qr-scanner";
import { ScanModal } from "./scan-modal";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { TableEmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/hooks/use-translation";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";
import { pixelHeightClass } from "@/lib/csp-style-classes";

interface TrackerDocument {
  id: number;
  documentNo: string;
  title: string;
  formLink: string | null;
  currentStatus: string | null;
  lastPerson: string | null;
  lastTimestamp: string | null;
  lastLocation: string | null;
  lastRemarks: string | null;
  lastAction: string | null;
  lastOffice: string | null;
  lastUnit: string | null;
  totalActions: number;
  createdAt: string;
}

interface TrackerStats {
  totalDocuments: number;
  receivedCount: number;
  releasedCount: number;
  forwardedCount: number;
  noActivityCount: number;
}

type SortField =
  | "documentNo"
  | "title"
  | "createdAt"
  | "totalActions"
  | "lastTimestamp";
type SortDir = "asc" | "desc";
type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

function trackerStatusLabel(status: string | null, t: Translate) {
  if (!status) return t("tracker.status.noActivity");
  if (status === "INCOMING") return t("tracker.status.received");
  if (status === "OUTGOING") return t("tracker.status.released");
  if (status === "INTERNAL") return t("tracker.status.forwarded");
  if (status === "Received") return t("tracker.status.received");
  if (status === "Released") return t("tracker.status.released");
  if (status === "Forwarded") return t("tracker.status.forwarded");
  return status;
}

function statusBadge(status: string | null, t: Translate) {
  if (!status)
    return (
      <span className="text-muted-foreground text-xs">
        {t("tracker.status.noActivity")}
      </span>
    );
  const styles: Record<string, string> = {
    INCOMING: "bg-green-100 text-green-700 hover:bg-green-100",
    OUTGOING: "bg-orange-100 text-orange-700 hover:bg-orange-100",
    INTERNAL: "bg-blue-100 text-blue-700 hover:bg-blue-100",
    Received: "bg-green-100 text-green-700 hover:bg-green-100",
    Released: "bg-orange-100 text-orange-700 hover:bg-orange-100",
    Forwarded: "bg-blue-100 text-blue-700 hover:bg-blue-100",
  };
  return (
    <Badge
      variant="secondary"
      className={styles[status] ?? "bg-gray-100 text-gray-700"}
    >
      {trackerStatusLabel(status, t)}
    </Badge>
  );
}

const UNIT_OFFICES = [
  "CEST",
  "CEST RPMO",
  "CEST TO",
  "TO (Technical Operations)",
  "ORD (Office of the Regional Director)",
  "FAS Budget",
  "FAS Accounting",
  "PSTO Biliran",
  "PSTO Leyte",
  "PSTO Southern Leyte",
  "PSTO Samar",
  "PSTO Northern Samar",
  "PSTO Eastern Samar",
];

export function TrackerDashboardClient({ role: _role }: { role: string }) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const router = useRouter();
  const { toast } = useToast();

  const [documents, setDocuments] = useState<TrackerDocument[]>([]);
  const [stats, setStats] = useState<TrackerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [unitFilter, setUnitFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [showQrTemplate, setShowQrTemplate] = useState(false);
  const [qrDocumentNo, setQrDocumentNo] = useState<string | null>(null);
  const [qrTemplateHeight, setQrTemplateHeight] = useState(200);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const resizeIframeToContent = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) return;
      const target = (doc.querySelector(".page") as HTMLElement) || doc.body;
      const height = Math.max(
        target.scrollHeight || 0,
        target.offsetHeight || 0,
        (doc.documentElement && doc.documentElement.scrollHeight) || 0,
      );
      setQrTemplateHeight(height);
    } catch {
      // ignore cross-origin or other errors
    }
  };

  const handleDownloadFromIframe = async () => {
    if (!iframeRef.current) return;
    try {
      const iframe = iframeRef.current;
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) throw new Error("QR template not ready");
      const target = (doc.querySelector(".page") as HTMLElement) || doc.body;
      const dataUrl = await toPng(target, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `QR-Template-${qrDocumentNo}.png`;
      a.click();
    } catch {
      toast({
        title: t("tracker.toast.downloadFailed"),
        variant: "destructive",
      });
    }
  };
  const [totalCount, setTotalCount] = useState(0);

  const sortBy: SortField = "lastTimestamp";
  const sortDir: SortDir = "desc";

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [showQrScanner, setShowQrScanner] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanDocumentNo, setScanDocumentNo] = useState("");

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerTitle, setRegisterTitle] = useState("");
  const [registerFormLink, setRegisterFormLink] = useState("");
  const [registerRouteType, setRegisterRouteType] = useState("PSTO_INITIATED");
  const [registering, setRegistering] = useState(false);

  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(
    {
      lastTimestamp: true,
      documentNo: true,
      lastPerson: true,
      lastRemarks: true,
      lastOffice: true,
      lastAction: true,
    },
  );

  const columnLabels: Record<string, string> = {
    lastTimestamp: t("tracker.columns.timestamp"),
    documentNo: t("tracker.columns.documentNo"),
    lastPerson: t("tracker.columns.name"),
    lastRemarks: t("tracker.columns.remarks"),
    lastOffice: t("tracker.columns.office"),
    lastAction: t("tracker.columns.status"),
  };

  const handleToggleColumn = (column: string) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [column]: !prev[column],
    }));
  };

  const handlePageSizeChange = (newPageSize: number) => {
    setPageSize(newPageSize);
    setPage(1); // Reset to first page when changing page size
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerTitle.trim()) {
      toast({
        title: t("tracker.toast.titleRequired"),
        variant: "destructive",
      });
      return;
    }

    setRegistering(true);
    try {
      const res = await fetch("/api/tracker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: registerTitle.trim(),
          formLink: registerFormLink.trim() || null,
          routeType: registerRouteType,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast({
          title: t("common.unexpectedError"),
          description:
            data.message || t("tracker.toast.createFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      const data = await res.json();
      toast({
        title: t("tracker.register.success"),
        description: t("tracker.toast.registeredDescription", {
          documentNo: data.document_no,
        }),
      });

      // Reset form and close modal
      setRegisterTitle("");
      setRegisterFormLink("");
      setRegisterRouteType("PSTO_INITIATED");
      setShowRegisterModal(false);

      // Refresh documents list
      await fetchDocuments();
    } catch {
      toast({
        title: t("common.unexpectedError"),
        description: t("tracker.toast.createFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setRegistering(false);
    }
  };

  // Local (client-side) sorting to avoid refetching the table like Projects page
  const [localSortField, setLocalSortField] =
    useState<SortField>("lastTimestamp");
  const [localSortDir, setLocalSortDir] = useState<SortDir>("desc");

  const handleLocalSort = (field: SortField) => {
    const newDir: SortDir =
      localSortField === field && localSortDir === "asc" ? "desc" : "asc";
    setLocalSortField(field);
    setLocalSortDir(newDir);
    setPage(1);
  };

  const sortedDocuments = useMemo(() => {
    const docs = [...documents];
    const field = localSortField;
    const dir = localSortDir === "asc" ? 1 : -1;
    docs.sort((a, b) => {
      let aVal: any = (a as any)[field] ?? "";
      let bVal: any = (b as any)[field] ?? "";
      if (field === "createdAt" || field === "lastTimestamp") {
        const aTime = aVal ? new Date(aVal).getTime() : 0;
        const bTime = bVal ? new Date(bVal).getTime() : 0;
        if (aTime < bTime) return -1 * dir;
        if (aTime > bTime) return 1 * dir;
        return 0;
      }
      aVal = String(aVal).toLowerCase();
      bVal = String(bVal).toLowerCase();
      if (aVal < bVal) return -1 * dir;
      if (aVal > bVal) return 1 * dir;
      return 0;
    });
    return docs;
  }, [documents, localSortField, localSortDir]);

  const SortIcon = ({ field }: { field: SortField }) => {
    if (localSortField !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return localSortDir === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const visibleColumnCount =
    Object.values(visibleColumns).filter(Boolean).length + 1; // +1 for dropdown menu column

  const fetchStats = useCallback(async () => {
    // Refresh tracker totals from the API.
    setStatsLoading(true);
    try {
      const res = await fetch("/api/tracker/stats");
      if (res.ok) setStats(await res.json());
    } catch {
      // Non-critical
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchDocuments = useCallback(async () => {
    // Debounce guard
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter !== "All") params.set("status", statusFilter);
      if (unitFilter !== "All") params.set("unit", unitFilter);
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      params.set("sortBy", sortBy);
      params.set("sortDir", sortDir);

      const res = await fetch(`/api/tracker?${params.toString()}`);
      const data = await res.json();
      setDocuments(data.documents || []);
      setTotalPages(data.totalPages || 1);
      setTotalCount(data.totalCount || 0);
    } catch {
      toast({
        title: t("common.unexpectedError"),
        description: t("tracker.toast.loadFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [
    search,
    statusFilter,
    unitFilter,
    page,
    pageSize,
    sortBy,
    sortDir,
    toast,
  ]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    const timer = setTimeout(() => fetchDocuments(), 300);
    return () => clearTimeout(timer);
  }, [fetchDocuments]);

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tracker/${deleteId}`, { method: "DELETE" });
      if (res.ok) {
        toast({ title: t("tracker.toast.deleted") });
        fetchDocuments();
        fetchStats();
      } else {
        toast({
          title: t("common.unexpectedError"),
          description: t("tracker.toast.deleteFailedDescription"),
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: t("common.unexpectedError"),
        description: t("tracker.toast.deleteFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const handleQrScanSuccess = (decodedText: string) => {
    const parsed = parseTrackerQrPayload(decodedText);
    if (!parsed?.documentNo) return;

    setShowQrScanner(false);
    setScanDocumentNo(parsed.documentNo);
    setShowScanModal(true);
  };

  const handleExportCSV = () => {
    if (documents.length === 0) return;
    const headers = [
      t("tracker.columns.timestamp"),
      t("tracker.columns.documentNo"),
      t("tracker.columns.name"),
      t("tracker.columns.remarks"),
      t("tracker.columns.office"),
      t("tracker.columns.action"),
    ];
    const rows = documents.map((doc) => [
      doc.lastTimestamp
        ? format(new Date(doc.lastTimestamp), "yyyy-MM-dd HH:mm:ss")
        : "",
      doc.documentNo,
      `"${(doc.lastPerson || "").replace(/"/g, '""')}"`,
      `"${(doc.lastRemarks || "").replace(/"/g, '""')}"`,
      doc.lastOffice || doc.lastUnit || "",
      doc.lastAction || "",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cest-tracker-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/api/tracker/import", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        payload.error || t("tracker.toast.importFailedDescription"),
      );
    }

    toast({
      title: t("tracker.toast.importCompleted"),
      description: t("tracker.toast.importCompletedDescription", {
        imported: payload.imported,
        errors: payload.errors?.length || 0,
      }),
    });

    await Promise.all([fetchDocuments(), fetchStats()]);
  };

  // Full-page skeleton on initial load (before first data arrives)
  if (loading && documents.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton />
        <KpiGridSkeleton count={4} cols="grid-cols-2 sm:grid-cols-4" />
        <ToolbarSkeleton />
        <DataTableSkeleton rows={8} columns={6} />
      </div>
    );
  }

  const kpiCards = [
    {
      title: t("tracker.kpi.total"),
      value: statsLoading ? 0 : (stats?.totalDocuments ?? 0),
      icon: Files,
      ...KPI_COLORS.total,
    },
    {
      title: t("tracker.kpi.received"),
      value: statsLoading ? 0 : (stats?.receivedCount ?? 0),
      icon: CheckCircle2,
      ...KPI_COLORS.success,
    },
    {
      title: t("tracker.kpi.released"),
      value: statsLoading ? 0 : (stats?.releasedCount ?? 0),
      icon: ArrowUpCircle,
      ...KPI_COLORS.warning,
    },
    {
      title: t("tracker.kpi.noActivity"),
      value: statsLoading ? 0 : (stats?.noActivityCount ?? 0),
      icon: Clock,
      ...KPI_COLORS.info,
    },
  ];

  return (
    <PageLayout
      header={{
        title: t("tracker.title"),
        description: t("tracker.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleExportCSV}
              disabled={documents.length === 0}
            >
              <Download className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">{t("common.export")}</span>
            </Button>
            {can(Permissions.TRACKER_MANAGE) && (
              <SpreadsheetImportDialog
                buttonLabel={t("tracker.import.buttonLabel")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("tracker.import.title")}
                description={t("tracker.import.description")}
                importLabel={t("tracker.import.importLabel")}
                onImport={handleImport}
                templateUrl="/import-templates/tracker-documents.csv"
              />
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setShowQrScanner(true)}
            >
              <QrCode className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">
                {t("tracker.actions.scan")}
              </span>
            </Button>
            {can(Permissions.TRACKER_MANAGE) && (
              <Button
                size="sm"
                className="h-9"
                onClick={() => setShowRegisterModal(true)}
              >
                <Plus className="h-4 w-4 mr-1 sm:mr-2" />
                {t("tracker.actions.register")}
              </Button>
            )}
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      <DataTableFilters
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        onSearch={() => {
          setPage(1);
        }}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        searchPlaceholder={t("tracker.searchPlaceholder")}
        visibleColumns={visibleColumns}
        onToggleColumn={handleToggleColumn}
        columnLabels={columnLabels}
        hasActiveFilters={statusFilter !== "All" || unitFilter !== "All"}
        onClearFilters={() => {
          setStatusFilter("All");
          setUnitFilter("All");
          setPage(1);
        }}
        filterContent={
          <>
            <FilterField label={t("tracker.columns.status")}>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("tracker.filterByStatus")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">{t("tracker.allStatus")}</SelectItem>
                  <SelectItem value="Received">
                    {t("tracker.status.received")}
                  </SelectItem>
                  <SelectItem value="Released">
                    {t("tracker.status.released")}
                  </SelectItem>
                  <SelectItem value="Forwarded">
                    {t("tracker.status.forwarded")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label={t("tracker.unit")}>
              <Select
                value={unitFilter}
                onValueChange={(v) => {
                  setUnitFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("tracker.filterByUnit")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">{t("tracker.allUnits")}</SelectItem>
                  {UNIT_OFFICES.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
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
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                {visibleColumns.lastTimestamp && (
                  <TableHead
                    className="w-[160px] cursor-pointer select-none hover:text-foreground whitespace-nowrap"
                    onClick={() => handleLocalSort("lastTimestamp")}
                  >
                    <span>{t("tracker.columns.timestamp")} </span>
                    <SortIcon field="lastTimestamp" />
                  </TableHead>
                )}
                {visibleColumns.documentNo && (
                  <TableHead
                    className="w-[160px] cursor-pointer select-none hover:text-foreground whitespace-nowrap"
                    onClick={() => handleLocalSort("documentNo")}
                  >
                    <span>{t("tracker.columns.documentNo")} </span>
                    <SortIcon field="documentNo" />
                  </TableHead>
                )}
                {visibleColumns.lastPerson && (
                  <TableHead className="w-[150px]">
                    {t("tracker.columns.name")}
                  </TableHead>
                )}
                {visibleColumns.lastRemarks && (
                  <TableHead className="">
                    {t("tracker.columns.remarks")}
                  </TableHead>
                )}
                {visibleColumns.lastOffice && (
                  <TableHead className="w-[120px]">
                    {t("tracker.columns.office")}
                  </TableHead>
                )}
                {visibleColumns.lastAction && (
                  <TableHead className="w-[120px]">
                    {t("tracker.columns.status")}
                  </TableHead>
                )}
                <TableHead className="w-[50px]">
                  {t("common.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <>
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <TableRow key={`skeleton-${idx}`}>
                      {visibleColumns.lastTimestamp && (
                        <TableCell>
                          <Skeleton className="h-5 w-32" />
                        </TableCell>
                      )}
                      {visibleColumns.documentNo && (
                        <TableCell>
                          <Skeleton className="h-5 w-20" />
                        </TableCell>
                      )}
                      {visibleColumns.lastPerson && (
                        <TableCell>
                          <Skeleton className="h-5 w-24" />
                        </TableCell>
                      )}
                      {visibleColumns.lastRemarks && (
                        <TableCell>
                          <Skeleton className="h-5 w-40" />
                        </TableCell>
                      )}
                      {visibleColumns.lastOffice && (
                        <TableCell>
                          <Skeleton className="h-5 w-20" />
                        </TableCell>
                      )}
                      {visibleColumns.lastAction && (
                        <TableCell>
                          <Skeleton className="h-5 w-20" />
                        </TableCell>
                      )}
                      <TableCell>
                        <Skeleton className="h-5 w-8" />
                      </TableCell>
                    </TableRow>
                  ))}
                </>
              ) : documents.length === 0 ? (
                <TableEmptyState
                  colSpan={visibleColumnCount}
                  title={t("tracker.kpi.noActivity")}
                  description={
                    statusFilter !== "All" || unitFilter !== "All" || search
                      ? t("tracker.emptyFiltered")
                      : t("tracker.empty")
                  }
                />
              ) : (
                sortedDocuments.map((doc) => (
                  <TableRow key={doc.id} className="group">
                    {visibleColumns.lastTimestamp && (
                      <TableCell className="text-sm">
                        {doc.lastTimestamp
                          ? format(
                              new Date(doc.lastTimestamp),
                              "yyyy-MM-dd HH:mm:ss",
                            )
                          : "—"}
                      </TableCell>
                    )}
                    {visibleColumns.documentNo && (
                      <TableCell className="text-sm font-medium">
                        <Link
                          href={`/tracker/${doc.documentNo}`}
                          className="text-blue-600 hover:underline"
                        >
                          {doc.documentNo}
                        </Link>
                      </TableCell>
                    )}
                    {visibleColumns.lastPerson && (
                      <TableCell className="text-sm">
                        {doc.lastPerson || "—"}
                      </TableCell>
                    )}
                    {visibleColumns.lastRemarks && (
                      <TableCell className="text-sm max-w-[300px] truncate">
                        {doc.lastRemarks || "—"}
                      </TableCell>
                    )}
                    {visibleColumns.lastOffice && (
                      <TableCell className="text-sm">
                        {doc.lastOffice || doc.lastUnit || "—"}
                      </TableCell>
                    )}
                    {visibleColumns.lastAction && (
                      <TableCell>{statusBadge(doc.lastAction, t)}</TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      <div className="flex gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                          onClick={() =>
                            router.push(`/tracker/${doc.documentNo}`)
                          }
                          aria-label={t("tracker.actions.view")}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7"
                          onClick={() => {
                            setQrDocumentNo(doc.documentNo);
                            setShowQrTemplate(true);
                          }}
                          aria-label={t("tracker.actions.printQr")}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </Button>
                        {can(Permissions.TRACKER_MANAGE) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button-delete"
                            onClick={() => setDeleteId(doc.id)}
                            aria-label={t("tracker.actions.delete")}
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
          currentPage={page}
          totalPages={totalPages}
          onPageChange={(p) => setPage(p)}
          totalCount={totalCount}
          pageSize={pageSize}
          onPageSizeChange={handlePageSizeChange}
        />
      </DataTableCard>

      {/* Delete confirmation */}
      <Dialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tracker.delete.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("tracker.delete.message")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              {t("tracker.actions.cancel")}
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {t("tracker.delete.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR Scanner Modal */}
      {showQrScanner && (
        <QrScanner
          onScanSuccess={handleQrScanSuccess}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      {/* QR Template Modal */}
      <Dialog
        open={showQrTemplate}
        onOpenChange={() => setShowQrTemplate(false)}
      >
        <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] p-0 flex flex-col">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>
              {t("tracker.qrTemplateTitle", { documentNo: qrDocumentNo || "" })}
            </DialogTitle>
          </DialogHeader>
          <div className="px-4">
            <iframe
              ref={iframeRef}
              src={
                qrDocumentNo
                  ? `/tracker/qr-template?doc=${qrDocumentNo}`
                  : undefined
              }
              className={`w-full border-0 block overflow-hidden ${pixelHeightClass(qrTemplateHeight)}`}
              scrolling="no"
              onLoad={() => {
                resizeIframeToContent();
                setTimeout(resizeIframeToContent, 200);
              }}
            />
          </div>
          <DialogFooter className="gap-2 p-4 pt-2 border-t">
            <Button variant="outline" onClick={() => setShowQrTemplate(false)}>
              {t("tracker.actions.close")}
            </Button>
            <Button
              variant="outline"
              onClick={handleDownloadFromIframe}
              disabled={!qrDocumentNo}
            >
              <Download className="h-4 w-4 mr-2" />
              {t("tracker.actions.download")}
            </Button>
            <Button
              onClick={() => {
                if (iframeRef.current?.contentWindow)
                  iframeRef.current.contentWindow.print();
              }}
            >
              <Printer className="h-4 w-4 mr-2" />
              {t("tracker.actions.print")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scan Modal */}
      <ScanModal
        open={showScanModal}
        onOpenChange={setShowScanModal}
        documentNo={scanDocumentNo}
      />

      {/* Register Document Modal */}
      <Dialog
        open={showRegisterModal}
        onOpenChange={(open) => {
          if (!open) {
            setRegisterTitle("");
            setRegisterFormLink("");
            setRegisterRouteType("PSTO_INITIATED");
          }
          setShowRegisterModal(open);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("tracker.register.title")}</DialogTitle>
            <DialogDescription>
              {t("tracker.register.autoGenerated")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRegisterSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label>{t("tracker.register.documentNoLabel")}</Label>
              <Input
                value={t("tracker.register.autoValue")}
                disabled
                className="bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                {t("tracker.register.autoHelp")}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-route-type">
                {t("tracker.register.routingFlow")}
              </Label>
              <Select
                value={registerRouteType}
                onValueChange={setRegisterRouteType}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("tracker.register.chooseRoutingFlow")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PSTO_INITIATED">
                    {t("tracker.register.routePstoInitiated")}
                  </SelectItem>
                  <SelectItem value="TO_INITIATED">
                    {t("tracker.register.routeToInitiated")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-title">
                {t("tracker.columns.title")} *
              </Label>
              <Textarea
                id="register-title"
                placeholder={t("tracker.register.titlePlaceholder")}
                value={registerTitle}
                onChange={(e) => setRegisterTitle(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="register-form-link">
                {t("tracker.register.linkLabel")}{" "}
                <span className="text-muted-foreground font-normal">
                  {t("tracker.register.optional")}
                </span>
              </Label>
              <Input
                id="register-form-link"
                type="url"
                placeholder={t("tracker.register.linkPlaceholder")}
                value={registerFormLink}
                onChange={(e) => setRegisterFormLink(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {t("tracker.register.linkHelp")}
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowRegisterModal(false)}
                disabled={registering}
              >
                {t("tracker.actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={registering || !registerTitle.trim()}
              >
                {registering && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                {t("tracker.register.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
