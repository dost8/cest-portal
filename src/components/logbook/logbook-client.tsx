"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Plus,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Pencil,
  ArrowDownToLine,
  RefreshCw,
  History,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  BarChart3,
  Paperclip,
  X,
  Eye,
  QrCode,
  Printer,
  Download,
} from "lucide-react";
import { TableEmptyState } from "@/components/ui/empty-state";
import { format } from "date-fns";
import { toPng } from "html-to-image";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { formatCurrency } from "@/lib/utils";
import { KPI_COLORS, BADGE_COLORS } from "@/components/layout/ui-constants";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import {
  type LogbookPaginationData,
  type LogbookStatsData,
  type LogbookType,
} from "@/lib/logbook-data";
import { logger } from "@/lib/logger";
import {
  minPercentWidthClass,
  pixelHeightClass,
} from "@/lib/csp-style-classes";
import { DataTableSkeleton } from "@/components/skeletons/skeleton-primitives";

interface InternalEntry {
  id: string;
  code: string;
  date: string;
  time: string;
  documentTitle: string;
  documentType: string | null;
  releasedBy: string | null;
  receivedBy: string | null;
  status: string;
  remarks: string | null;
  attachmentLinks: string[];
}

interface IncomingEntry {
  id: string;
  code: string;
  date: string;
  time: string;
  documentTitle: string;
  documentType: string | null;
  amount: number | null;
  source: string | null;
  receivedBy: string | null;
  releasedTo: string | null;
  status: string;
  remarks: string | null;
  proofLink: string | null;
  attachmentLinks: string[];
}

interface OutgoingEntry {
  id: string;
  code: string;
  date: string;
  time: string;
  documentTitle: string;
  amount: number | null;
  checkAda: string | null;
  dateReleasedCheck: string | null;
  documentType: string | null;
  releasedBy: string | null;
  receivedBy: string | null;
  status: string;
  remarks: string | null;
  comment: string | null;
  attachmentLinks: string[];
}

type LogbookEntry = InternalEntry | IncomingEntry | OutgoingEntry;
type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

interface Props {
  initialItems: LogbookEntry[];
  initialPagination: LogbookPaginationData;
  initialStats: LogbookStatsData;
  role: string;
}

interface DateRange {
  start: string;
  end: string;
}

const translateLogbookStatus = (
  status: string | null | undefined,
  t: Translate,
) => {
  const normalized = status?.toLowerCase() || "";
  if (
    ["done", "received", "ongoing", "returned", "cancelled"].includes(
      normalized,
    )
  ) {
    return t(`logbook.status.${normalized}`);
  }
  return status || t("logbook.notAvailable");
};

const statusBadge = (status: string, t: Translate) => {
  const s = status?.toLowerCase() || "";
  if (s === "done" || s === "received")
    return (
      <Badge className={BADGE_COLORS.green}>
        {translateLogbookStatus(status, t)}
      </Badge>
    );
  if (s === "ongoing")
    return (
      <Badge className={BADGE_COLORS.blue}>
        {translateLogbookStatus(status, t)}
      </Badge>
    );
  if (s === "returned")
    return (
      <Badge className={BADGE_COLORS.yellow}>
        {translateLogbookStatus(status, t)}
      </Badge>
    );
  if (s === "cancelled")
    return (
      <Badge variant="destructive">{translateLogbookStatus(status, t)}</Badge>
    );
  return <Badge variant="outline">{translateLogbookStatus(status, t)}</Badge>;
};

const formatDate = (dateStr: string) => {
  try {
    return format(new Date(dateStr), "MMM dd, yyyy");
  } catch {
    return dateStr;
  }
};

const formatAmount = (amount: number | null) => {
  if (amount === null || amount === undefined) return "-";
  return formatCurrency(amount);
};

const generateAutoCode = (_type: string) => {
  return "";
};

const getCurrentDate = () => format(new Date(), "yyyy-MM-dd");
const getCurrentTime = () => format(new Date(), "HH:mm:ss");
const EMPTY_VALUE = "-";
const getTabEntryLabel = (tab: string, t: Translate) =>
  tab === "internal"
    ? t("logbook.entryType.internal")
    : tab === "incoming"
      ? t("logbook.entryType.incoming")
      : t("logbook.entryType.outgoing");

const getTabEntryLabelLower = (tab: string, t: Translate) =>
  tab === "internal"
    ? t("logbook.entryType.internalLower")
    : tab === "incoming"
      ? t("logbook.entryType.incomingLower")
      : t("logbook.entryType.outgoingLower");

const isTrackableDocumentCode = (code: string) => code.trim().length > 0;
const logbookTableClassName =
  "w-max min-w-full table-auto text-[11px] xl:text-xs";
const logbookHeaderClassName =
  "h-9 whitespace-nowrap px-1.5 text-[11px] xl:px-2 xl:text-xs";
const logbookCellClassName = "whitespace-nowrap px-1.5 py-2 xl:px-2";
const logbookCompactHeaderClassName = `${logbookHeaderClassName} w-[72px]`;
const logbookCompactCellClassName = `${logbookCellClassName} whitespace-nowrap`;
const logbookTextCellClassName = `${logbookCellClassName} text-xs`;
const logbookSecondaryHeaderClassName = `${logbookHeaderClassName} hidden 2xl:table-cell`;
const logbookSecondaryCellClassName = `${logbookTextCellClassName} hidden 2xl:table-cell`;
const logbookActionsHeaderClassName = `${logbookHeaderClassName} w-[118px] text-right`;
const logbookActionsCellClassName = `${logbookCellClassName} w-[118px]`;
const logbookDialogContentClassName = "max-h-[85vh] max-w-2xl overflow-y-auto";
const buildLogbookAttachmentHref = (link: string) =>
  `/api/logbook/attachments?ref=${encodeURIComponent(link)}`;

const renderAttachmentLinks = (
  links: string[] | null | undefined,
  t: Translate,
  compact = true,
) => {
  if (!Array.isArray(links) || links.length === 0) {
    return compact ? (
      "-"
    ) : (
      <p className="mt-0.5 text-muted-foreground">
        {t("logbook.attachments.none")}
      </p>
    );
  }

  if (compact) {
    return (
      <div className="flex max-h-16 max-w-[140px] flex-wrap gap-1 overflow-y-auto">
        {links.map((link: string, index: number) => (
          <a
            key={`${link}-${index}`}
            href={buildLogbookAttachmentHref(link)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/15 hover:underline"
          >
            <Paperclip className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {t("logbook.attachments.fileNumber", { number: index + 1 })}
            </span>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-1.5 space-y-1.5">
      <div className="space-y-1.5">
        {links.map((link: string, index: number) => (
          <a
            key={`${link}-${index}`}
            href={buildLogbookAttachmentHref(link)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 items-center gap-1.5 rounded-md bg-muted/40 px-2 py-1 text-xs font-medium text-primary hover:bg-muted hover:underline"
          >
            <Paperclip className="h-3 w-3 shrink-0" />
            <span className="min-w-0 truncate">
              {t("logbook.attachments.fileNumber", { number: index + 1 })}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
};

const buildLogbookExportUrl = ({
  activeTab,
  search,
  filterStatus,
  dateRange,
}: {
  activeTab: string;
  search: string;
  filterStatus: string;
  dateRange: DateRange;
}) => {
  const params = new URLSearchParams({
    type: activeTab,
    format: "xlsx",
  });

  if (search) params.set("search", search);
  if (filterStatus) params.set("status", filterStatus);
  if (dateRange.start) params.set("startDate", dateRange.start);
  if (dateRange.end) params.set("endDate", dateRange.end);

  return `/api/export/logbook?${params.toString()}`;
};

export function LogbookClient({
  initialItems,
  initialPagination,
  initialStats,
  role: _role,
}: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { can } = usePermissions();
  const [activeTab, setActiveTab] = useState<LogbookType>("internal");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [dateRange, setDateRange] = useState<DateRange>({
    start: "",
    end: "",
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sortField, setSortField] = useState<string>("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.limit);
  const [showCharts, setShowCharts] = useState(false);
  const [selectedEntries, setSelectedEntries] = useState<string[]>([]);
  const [viewItem, setViewItem] = useState<any>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [nextCodeLoading, setNextCodeLoading] = useState(false);
  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [duplicateEntries, setDuplicateEntries] = useState<
    { title: string; entries: any[] }[]
  >([]);
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [qrDocumentNo, setQrDocumentNo] = useState<string | null>(null);
  const [showQrTemplate, setShowQrTemplate] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [qrTemplateHeight, setQrTemplateHeight] = useState(200);
  const [dataItems, setDataItems] = useState<LogbookEntry[]>(initialItems);
  const [pagination, setPagination] =
    useState<LogbookPaginationData>(initialPagination);
  const [stats, setStats] = useState<LogbookStatsData>(initialStats);
  const [loading, setLoading] = useState(false);
  const skipInitialFetch = useRef(true);
  const qrIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [internalVisibleCols, setInternalVisibleCols] = useState({
    code: true,
    date: true,
    time: true,
    documentTitle: true,
    documentType: true,
    releasedBy: true,
    receivedBy: true,
    status: true,
    remarks: true,
    attachments: true,
    actions: true,
  });

  const [incomingVisibleCols, setIncomingVisibleCols] = useState({
    code: true,
    date: true,
    time: true,
    documentTitle: true,
    documentType: true,
    amount: true,
    source: true,
    receivedBy: true,
    releasedTo: true,
    status: true,
    remarks: true,
    proofLink: true,
    attachments: true,
    actions: true,
  });

  const [outgoingVisibleCols, setOutgoingVisibleCols] = useState({
    code: true,
    date: true,
    time: true,
    documentTitle: true,
    documentType: true,
    amount: true,
    checkAda: true,
    dateReleasedCheck: true,
    releasedBy: true,
    receivedBy: true,
    status: true,
    remarks: true,
    comment: false,
    attachments: false,
    actions: true,
  });

  const columnLabels = {
    code: t("logbook.columns.code"),
    date: t("logbook.columns.date"),
    time: t("logbook.columns.time"),
    documentTitle: t("logbook.columns.documentTitle"),
    documentType: t("logbook.columns.documentType"),
    amount: t("logbook.columns.amount"),
    source: t("logbook.columns.source"),
    releasedBy: t("logbook.columns.releasedBy"),
    receivedBy: t("logbook.columns.receivedBy"),
    releasedTo: t("logbook.columns.releasedTo"),
    checkAda: t("logbook.columns.checkAda"),
    dateReleasedCheck: t("logbook.columns.dateReleasedCheck"),
    comment: t("logbook.columns.comment"),
    proofLink: t("logbook.columns.proofLink"),
    status: t("logbook.columns.status"),
    remarks: t("logbook.columns.remarks"),
    attachments: t("logbook.columns.attachments"),
    actions: t("logbook.columns.actions"),
  };

  const getCurrentVisibleCols = () => {
    if (activeTab === "internal") return internalVisibleCols;
    if (activeTab === "incoming") return incomingVisibleCols;
    return outgoingVisibleCols;
  };

  const setCurrentVisibleCols = (cols: any) => {
    if (activeTab === "internal") setInternalVisibleCols(cols);
    else if (activeTab === "incoming") setIncomingVisibleCols(cols);
    else setOutgoingVisibleCols(cols);
  };

  const toggleCol = (col: string) => {
    const currentCols = getCurrentVisibleCols();
    setCurrentVisibleCols({
      ...currentCols,
      [col]: !currentCols[col as keyof typeof currentCols],
    });
  };

  const [internalForm, setInternalForm] = useState({
    code: generateAutoCode("internal"),
    date: getCurrentDate(),
    time: getCurrentTime(),
    documentTitle: "",
    documentType: "",
    releasedBy: "",
    receivedBy: "",
    status: "Ongoing",
    remarks: "",
    attachmentLinks: [] as string[],
  });

  const [incomingForm, setIncomingForm] = useState({
    code: generateAutoCode("incoming"),
    date: getCurrentDate(),
    time: getCurrentTime(),
    documentTitle: "",
    documentType: "",
    amount: "",
    source: "",
    receivedBy: "",
    releasedTo: "",
    status: "Received",
    remarks: "",
    proofLink: "",
    attachmentLinks: [] as string[],
  });

  const [outgoingForm, setOutgoingForm] = useState({
    code: generateAutoCode("outgoing"),
    date: getCurrentDate(),
    time: getCurrentTime(),
    documentTitle: "",
    amount: "",
    checkAda: "",
    dateReleasedCheck: "",
    documentType: "",
    releasedBy: "",
    receivedBy: "",
    status: "Done",
    remarks: "",
    comment: "",
    attachmentLinks: [] as string[],
  });

  const [editItem, setEditItem] = useState<any>(null);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const fetchData = useCallback(
    async (options?: {
      page?: number;
      limit?: number;
      tab?: LogbookType;
      signal?: AbortSignal;
    }) => {
      const nextPage = options?.page ?? currentPage;
      const nextLimit = options?.limit ?? pageSize;
      const nextTab = options?.tab ?? activeTab;
      const params = new URLSearchParams({
        type: nextTab,
        page: String(nextPage),
        limit: String(nextLimit),
        sortBy: sortField,
        sortOrder,
      });

      if (search) params.set("search", search);
      if (filterStatus) params.set("status", filterStatus);
      if (dateRange.start) params.set("startDate", dateRange.start);
      if (dateRange.end) params.set("endDate", dateRange.end);

      setLoading(true);

      try {
        const response = await fetch(`/api/logbook?${params.toString()}`, {
          signal: options?.signal,
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            `Failed to load ${nextTab} logbook data (${response.status})`,
          );
        }

        const data = await response.json();
        const nextPagination: LogbookPaginationData = data.pagination ?? {
          page: nextPage,
          limit: nextLimit,
          total: Array.isArray(data.items) ? data.items.length : 0,
          totalPages: 0,
          hasNext: false,
          hasPrev: nextPage > 1,
        };

        if (
          nextPagination.totalPages > 0 &&
          nextPage > nextPagination.totalPages
        ) {
          setCurrentPage(nextPagination.totalPages);
          return;
        }

        setDataItems(data.items || []);
        setPagination(nextPagination);
        if (data.stats) {
          setStats(data.stats);
        }
      } catch (error) {
        if (options?.signal?.aborted) return;
        logger.error("Failed to fetch logbook data:", error);
      } finally {
        if (!options?.signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      activeTab,
      currentPage,
      dateRange.end,
      dateRange.start,
      filterStatus,
      pageSize,
      search,
      sortField,
      sortOrder,
    ],
  );

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }

    const controller = new AbortController();
    fetchData({ signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [fetchData]);

  const allCurrentPageSelected =
    dataItems.length > 0 &&
    dataItems.every((item) => selectedEntries.includes(item.id));

  const allStatuses = stats.availableStatuses;
  const uploadButtonLabel = uploading
    ? t("logbook.upload.uploading")
    : t("logbook.upload.chooseFiles");
  const uploadDescription = uploading
    ? t("logbook.upload.descriptionUploading")
    : t("logbook.upload.description");
  const statusOptions = [
    "Ongoing",
    "Done",
    "Returned",
    "Cancelled",
    "Received",
  ];
  const kpiCards = [
    {
      title: t("logbook.kpi.total"),
      value: stats.totalEntries,
      icon: FileText,
      ...KPI_COLORS.total,
    },
    {
      title: t("logbook.kpi.internalDone"),
      value: stats.internalDone,
      icon: CheckCircle2,
      ...KPI_COLORS.success,
    },
    {
      title: t("logbook.kpi.internalOngoing"),
      value: stats.internalOngoing,
      icon: Clock,
      ...KPI_COLORS.info,
    },
    {
      title: t("logbook.kpi.incomingReceived"),
      value: stats.incomingReceived,
      icon: ArrowDownToLine,
      ...KPI_COLORS.purple,
    },
  ];

  // Enhanced handlers
  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files || []);

    if (files.length === 0) return;

    setUploadedFiles(files);
    setUploading(true);

    try {
      const uploadPromises = files.map(async (file) => {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("itemId", editItem?.id || "temp");
        formData.append("type", activeTab);

        const response = await fetch("/api/logbook/upload", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Upload failed for ${file.name}`);
        }

        const result = await response.json();
        return {
          originalName: file.name,
          filePath: result.filePath,
          fileName: result.fileName,
        };
      });

      const uploadedResults = await Promise.all(uploadPromises);

      // Update the appropriate form with uploaded file URLs
      if (editItem) {
        // Editing existing item
        setEditItem((prev: any) => ({
          ...prev,
          attachmentLinks: [
            ...(prev.attachmentLinks || []),
            ...uploadedResults.map((r) => r.filePath),
          ],
        }));
      } else {
        // Creating new item
        if (activeTab === "internal") {
          setInternalForm((prev) => ({
            ...prev,
            attachmentLinks: [
              ...prev.attachmentLinks,
              ...uploadedResults.map((r) => r.filePath),
            ],
          }));
        } else if (activeTab === "incoming") {
          setIncomingForm((prev) => ({
            ...prev,
            attachmentLinks: [
              ...prev.attachmentLinks,
              ...uploadedResults.map((r) => r.filePath),
            ],
          }));
        } else if (activeTab === "outgoing") {
          setOutgoingForm((prev) => ({
            ...prev,
            attachmentLinks: [
              ...prev.attachmentLinks,
              ...uploadedResults.map((r) => r.filePath),
            ],
          }));
        }
      }

      // Clear uploaded files display after successful upload
      setUploadedFiles([]);

      toast({
        title: t("logbook.toast.uploadSuccess"),
        description: t("logbook.toast.uploadSuccessDescription", {
          count: files.length,
        }),
      });
    } catch (error) {
      logger.error("Upload error:", error);
      toast({
        title: t("logbook.toast.uploadFailed"),
        description: t("logbook.toast.uploadFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      // Clear the file input
      if (event.target) {
        event.target.value = "";
      }
    }
  };

  const handleImport = async (file: File) => {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("type", activeTab);

      const response = await fetch("/api/logbook/import", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload.error || t("logbook.toast.importFailedDescription"),
        );
      }

      toast({
        title: t("logbook.toast.importSuccess"),
        description: t("logbook.toast.importSuccessDescription", {
          count: payload.imported,
          errors: payload.errors?.length || 0,
        }),
      });
      setCurrentPage(1);
      await fetchData({ page: 1, limit: pageSize });
    } catch (error) {
      toast({
        title: t("logbook.toast.importFailed"),
        description:
          error instanceof Error
            ? error.message
            : t("logbook.toast.importFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAction = async (action: string, newStatus?: string) => {
    if (selectedEntries.length === 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/logbook/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          entryIds: selectedEntries,
          type: activeTab,
          newStatus,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("logbook.toast.error"),
          description: err.error || t("logbook.toast.bulkFailed"),
          variant: "destructive",
        });
        return;
      }
      const data = await res.json();
      if (action === "delete") {
        toast({
          title: t("logbook.toast.entriesDeleted"),
          description: t("logbook.toast.entriesDeletedDescription", {
            count: data.deletedCount ?? selectedEntries.length,
          }),
        });
      } else {
        toast({
          title: t("logbook.toast.statusUpdated"),
          description: t("logbook.toast.statusUpdatedDescription", {
            count: data.updatedCount ?? selectedEntries.length,
          }),
        });
      }
      setSelectedEntries([]);
      if (action === "delete") setBulkDeleteOpen(false);
      await fetchData();
    } catch {
      toast({
        title: t("logbook.toast.error"),
        description: t("logbook.toast.bulkFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateCheck = async () => {
    try {
      const response = await fetch(
        `/api/logbook?type=${activeTab}&mode=duplicates`,
        {
          cache: "no-store",
        },
      );

      // Key = documentTitle (lowercase) + date (YYYY-MM-DD) — same title on the same date is a true duplicate
      if (!response.ok) {
        throw new Error(`Failed to load duplicate groups (${response.status})`);
      }

      const data = await response.json();
      const groups = data.groups || [];

      if (groups.length > 0) {
        setDuplicateEntries(groups); /*
      .map((entries) => ({ title: `${entries[0].documentTitle} — ${new Date(entries[0].date).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })}`, entries }));

        */
        setDuplicateModalOpen(true);
        return;
      }

      toast({
        title: t("logbook.toast.noDuplicates"),
        description: t("logbook.toast.noDuplicatesDescription"),
      });
    } catch (error) {
      logger.error("Failed to fetch duplicate entries:", error);
      toast({
        title: t("logbook.toast.error"),
        description: t("logbook.toast.duplicateFailed"),
        variant: "destructive",
      });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      let body: any;
      if (activeTab === "internal") {
        body = { type: "internal", ...internalForm };
      } else if (activeTab === "incoming") {
        body = {
          type: "incoming",
          ...incomingForm,
          amount: incomingForm.amount ? parseFloat(incomingForm.amount) : null,
        };
      } else {
        body = {
          type: "outgoing",
          ...outgoingForm,
          amount: outgoingForm.amount ? parseFloat(outgoingForm.amount) : null,
        };
      }
      const res = await fetch("/api/logbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("logbook.toast.error"),
          description: err.error || t("logbook.toast.saveFailed"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("logbook.toast.entrySaved"),
        description: t("logbook.toast.entrySavedDescription"),
      });
      setDialogOpen(false);
      resetForms();
      setCurrentPage(1);
      await fetchData({ page: 1 });
    } catch {
      toast({
        title: t("logbook.toast.error"),
        description: t("logbook.toast.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async () => {
    if (!editItem) return;
    setSaving(true);
    try {
      const { id, ...rest } = editItem;
      const res = await fetch("/api/logbook", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, type: activeTab, ...rest }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("logbook.toast.error"),
          description: err.error || t("logbook.toast.updateFailed"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("logbook.toast.entryUpdated"),
        description: t("logbook.toast.entryUpdatedDescription"),
      });
      setEditDialogOpen(false);
      setEditItem(null);
      await fetchData();
    } catch {
      toast({
        title: t("logbook.toast.error"),
        description: t("logbook.toast.updateFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const applyNextCodeToActiveForm = (code: string) => {
    if (activeTab === "internal") {
      setInternalForm((prev) => ({ ...prev, code }));
    } else if (activeTab === "incoming") {
      setIncomingForm((prev) => ({ ...prev, code }));
    } else {
      setOutgoingForm((prev) => ({ ...prev, code }));
    }
  };

  const fetchNextTrackingCode = async () => {
    setNextCodeLoading(true);
    try {
      const response = await fetch(
        `/api/logbook?type=${activeTab}&mode=next-code`,
        {
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("Failed to load next tracking code");
      const data = await response.json();
      if (typeof data.code === "string" && data.code.trim()) {
        applyNextCodeToActiveForm(data.code);
      }
    } catch (error) {
      logger.error("Failed to load next tracking code:", error);
      toast({
        title: t("logbook.toast.trackingCodeUnavailable"),
        description: t("logbook.toast.trackingCodeUnavailableDescription"),
        variant: "destructive",
      });
    } finally {
      setNextCodeLoading(false);
    }
  };

  const resetForms = () => {
    setInternalForm({
      code: "",
      date: getCurrentDate(),
      time: getCurrentTime(),
      documentTitle: "",
      documentType: "",
      releasedBy: "",
      receivedBy: "",
      status: "Ongoing",
      remarks: "",
      attachmentLinks: [],
    });
    setIncomingForm({
      code: "",
      date: getCurrentDate(),
      time: getCurrentTime(),
      documentTitle: "",
      documentType: "",
      amount: "",
      source: "",
      receivedBy: "",
      releasedTo: "",
      status: "Received",
      remarks: "",
      proofLink: "",
      attachmentLinks: [],
    });
    setOutgoingForm({
      code: "",
      date: getCurrentDate(),
      time: getCurrentTime(),
      documentTitle: "",
      amount: "",
      checkAda: "",
      dateReleasedCheck: "",
      documentType: "",
      releasedBy: "",
      receivedBy: "",
      status: "Done",
      remarks: "",
      comment: "",
      attachmentLinks: [],
    });
    setUploadedFiles([]);
  };

  const openEdit = (item: any) => {
    setEditItem({ ...item });
    setUploadedFiles([]);
    setEditDialogOpen(true);
  };

  const openView = (item: any) => {
    setViewItem({ ...item });
    setViewDialogOpen(true);
  };

  const handleDeleteEntry = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const deleteUrl = new URL("/api/logbook", window.location.origin);
      deleteUrl.searchParams.set("id", deleteId);
      deleteUrl.searchParams.set("type", activeTab);

      const res = await fetch(deleteUrl.toString(), {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("logbook.toast.error"),
          description: err.error || t("logbook.toast.deleteFailed"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("logbook.toast.entryDeleted"),
        description: t("logbook.toast.entryDeletedDescription"),
      });
      await fetchData();
    } catch {
      toast({
        title: t("logbook.toast.error"),
        description: t("logbook.toast.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  const handleOpenTracking = (code: string) => {
    globalThis.location.href = `/track/${encodeURIComponent(code)}`;
  };

  const resizeQrIframeToContent = () => {
    const iframe = qrIframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) return;
      const target = (doc.querySelector(".page") as HTMLElement) || doc.body;
      const bodyStyles = iframe.contentWindow?.getComputedStyle(doc.body);
      const bodyPadding =
        parseFloat(bodyStyles?.paddingTop || "0") +
        parseFloat(bodyStyles?.paddingBottom || "0");
      const height = Math.ceil(
        target.getBoundingClientRect().height + bodyPadding,
      );
      setQrTemplateHeight(height);
    } catch {
      // Ignore iframe measurement errors.
    }
  };

  const handleDownloadQr = async () => {
    if (!qrDocumentNo) return;
    setDownloadingQr(true);
    try {
      const iframe = qrIframeRef.current;
      const doc = iframe?.contentDocument || iframe?.contentWindow?.document;
      if (!doc) throw new Error("QR template not ready");
      const target = (doc.querySelector(".page") as HTMLElement) || doc.body;
      const dataUrl = await toPng(target, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `QR-Template-${qrDocumentNo}.png`;
      link.click();
    } catch {
      toast({
        title: t("logbook.toast.downloadFailed"),
        variant: "destructive",
      });
    } finally {
      setDownloadingQr(false);
    }
  };

  const renderTrackingActions = (code: string) => {
    if (!can(Permissions.LOGBOOK_VIEW) || !isTrackableDocumentCode(code))
      return null;

    return (
      <>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 action-icon-button"
          onClick={() => handleOpenTracking(code)}
          aria-label={t("logbook.actions.openTrackingHistory")}
        >
          <History className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 action-icon-button"
          onClick={() => {
            setQrDocumentNo(code);
            setShowQrTemplate(true);
          }}
          aria-label={t("logbook.actions.openQrSlip")}
        >
          <QrCode className="h-4 w-4" />
        </Button>
      </>
    );
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    search,
    filterStatus,
    dateRange.start,
    dateRange.end,
    pageSize,
  ]);

  useEffect(() => {
    setSelectedEntries([]);
  }, [
    activeTab,
    search,
    filterStatus,
    dateRange.start,
    dateRange.end,
    currentPage,
    pageSize,
  ]);

  return (
    <PageLayout
      header={{
        title: t("nav.logbook"),
        description: t("logbook.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" asChild>
              <a
                href={buildLogbookExportUrl({
                  activeTab,
                  search,
                  filterStatus,
                  dateRange,
                })}
                download
              >
                <ArrowDownToLine className="h-4 w-4 mr-2" />
                {t("logbook.actions.exportExcel")}
              </a>
            </Button>
            {can(Permissions.LOGBOOK_MANAGE) && (
              <SpreadsheetImportDialog
                buttonLabel={t("logbook.import.buttonLabel")}
                buttonClassName="h-9"
                buttonSize="sm"
                title={t("logbook.import.title", {
                  type: getTabEntryLabel(activeTab, t),
                })}
                description={t("logbook.import.description", {
                  type: getTabEntryLabelLower(activeTab, t),
                })}
                importLabel={t("logbook.import.importLabel")}
                onImport={handleImport}
                templateUrl="/import-templates/logbook.csv"
              />
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => setAnalyticsModalOpen(true)}
            >
              <BarChart3 className="h-4 w-4 mr-2" />
              {t("logbook.actions.analytics")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={handleDuplicateCheck}
            >
              <AlertCircle className="h-4 w-4 mr-2" />
              {t("logbook.actions.checkDuplicates")}
            </Button>
            {can(Permissions.LOGBOOK_MANAGE) && (
              <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                  setDialogOpen(open);
                  if (open) {
                    resetForms();
                    void fetchNextTrackingCode();
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button size="sm" className="h-9">
                    <Plus className="h-4 w-4 mr-2" />
                    {t("logbook.actions.new")}
                  </Button>
                </DialogTrigger>
                <DialogContent className={logbookDialogContentClassName}>
                  <DialogHeader>
                    <DialogTitle>
                      {t("logbook.dialog.newTitle", {
                        type: getTabEntryLabel(activeTab, t),
                      })}
                    </DialogTitle>
                    <DialogDescription>
                      {t("logbook.dialog.newDescription", {
                        type: getTabEntryLabelLower(activeTab, t),
                      })}
                    </DialogDescription>
                  </DialogHeader>
                  {activeTab === "internal" && (
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.trackingCode")}</Label>
                          <Input
                            value={
                              internalForm.code ||
                              (nextCodeLoading
                                ? t("logbook.actions.loading")
                                : "")
                            }
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.dateAuto")}</Label>
                          <Input
                            type="date"
                            value={internalForm.date}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.timeAuto")}</Label>
                          <Input
                            type="time"
                            step="1"
                            value={internalForm.time}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.documentTitle")}</Label>
                        <Textarea
                          value={internalForm.documentTitle}
                          onChange={(e) =>
                            setInternalForm({
                              ...internalForm,
                              documentTitle: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.form.documentTypeAttached")}</Label>
                        <Input
                          value={internalForm.documentType}
                          onChange={(e) =>
                            setInternalForm({
                              ...internalForm,
                              documentType: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.releasedBy")}</Label>
                          <Input
                            value={internalForm.releasedBy}
                            onChange={(e) =>
                              setInternalForm({
                                ...internalForm,
                                releasedBy: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.receivedBy")}</Label>
                          <Input
                            value={internalForm.receivedBy}
                            onChange={(e) =>
                              setInternalForm({
                                ...internalForm,
                                receivedBy: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.status")}</Label>
                          <Select
                            value={internalForm.status}
                            onValueChange={(v) =>
                              setInternalForm({ ...internalForm, status: v })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Ongoing">
                                {translateLogbookStatus("Ongoing", t)}
                              </SelectItem>
                              <SelectItem value="Done">
                                {translateLogbookStatus("Done", t)}
                              </SelectItem>
                              <SelectItem value="Returned">
                                {translateLogbookStatus("Returned", t)}
                              </SelectItem>
                              <SelectItem value="Cancelled">
                                {translateLogbookStatus("Cancelled", t)}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.remarks")}</Label>
                        <Textarea
                          value={internalForm.remarks}
                          onChange={(e) =>
                            setInternalForm({
                              ...internalForm,
                              remarks: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.attachments")}</Label>
                        <FileUploadField
                          id="internal-files"
                          multiple
                          onChange={handleFileUpload}
                          onClear={() => setUploadedFiles([])}
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt,.csv"
                          disabled={uploading}
                          selectedFiles={uploadedFiles}
                          buttonLabel={uploadButtonLabel}
                          description={uploadDescription}
                        />
                      </div>
                    </div>
                  )}
                  {activeTab === "incoming" && (
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.trackingCode")}</Label>
                          <Input
                            value={
                              incomingForm.code ||
                              (nextCodeLoading
                                ? t("logbook.actions.loading")
                                : "")
                            }
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.dateAuto")}</Label>
                          <Input
                            type="date"
                            value={incomingForm.date}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.timeAuto")}</Label>
                          <Input
                            type="time"
                            step="1"
                            value={incomingForm.time}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.documentTitle")}</Label>
                          <Textarea
                            value={incomingForm.documentTitle}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                documentTitle: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>
                            {t("logbook.form.documentTypeAttached")}
                          </Label>
                          <Input
                            value={incomingForm.documentType}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                documentType: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.amount")}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={incomingForm.amount}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                amount: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.source")}</Label>
                          <Input
                            value={incomingForm.source}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                source: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.proofLink")}</Label>
                          <Input
                            value={incomingForm.proofLink}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                proofLink: e.target.value,
                              })
                            }
                            placeholder={t("logbook.form.proofLinkPlaceholder")}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.receivedBy")}</Label>
                          <Input
                            value={incomingForm.receivedBy}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                receivedBy: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.releasedTo")}</Label>
                          <Input
                            value={incomingForm.releasedTo}
                            onChange={(e) =>
                              setIncomingForm({
                                ...incomingForm,
                                releasedTo: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.status")}</Label>
                          <Select
                            value={incomingForm.status}
                            onValueChange={(v) =>
                              setIncomingForm({ ...incomingForm, status: v })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Received">
                                {translateLogbookStatus("Received", t)}
                              </SelectItem>
                              <SelectItem value="Returned">
                                {translateLogbookStatus("Returned", t)}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.remarks")}</Label>
                        <Textarea
                          value={incomingForm.remarks}
                          onChange={(e) =>
                            setIncomingForm({
                              ...incomingForm,
                              remarks: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.attachments")}</Label>
                        <FileUploadField
                          id="incoming-files"
                          multiple
                          onChange={handleFileUpload}
                          onClear={() => setUploadedFiles([])}
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt,.csv"
                          disabled={uploading}
                          selectedFiles={uploadedFiles}
                          buttonLabel={uploadButtonLabel}
                          description={uploadDescription}
                        />
                      </div>
                    </div>
                  )}
                  {activeTab === "outgoing" && (
                    <div className="grid gap-4 py-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.trackingCode")}</Label>
                          <Input
                            value={
                              outgoingForm.code ||
                              (nextCodeLoading
                                ? t("logbook.actions.loading")
                                : "")
                            }
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.dateAuto")}</Label>
                          <Input
                            type="date"
                            value={outgoingForm.date}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.form.timeAuto")}</Label>
                          <Input
                            type="time"
                            step="1"
                            value={outgoingForm.time}
                            readOnly
                            className="bg-muted"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.documentTitle")}</Label>
                          <Textarea
                            value={outgoingForm.documentTitle}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                documentTitle: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>
                            {t("logbook.form.documentTypeAttached")}
                          </Label>
                          <Input
                            value={outgoingForm.documentType}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                documentType: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.amount")}</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={outgoingForm.amount}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                amount: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.checkAda")}</Label>
                          <Input
                            value={outgoingForm.checkAda}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                checkAda: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>
                            {t("logbook.columns.dateReleasedCheck")}
                          </Label>
                          <Input
                            type="date"
                            value={outgoingForm.dateReleasedCheck}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                dateReleasedCheck: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.releasedBy")}</Label>
                          <Input
                            value={outgoingForm.releasedBy}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                releasedBy: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.receivedBy")}</Label>
                          <Input
                            value={outgoingForm.receivedBy}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                receivedBy: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.status")}</Label>
                          <Select
                            value={outgoingForm.status}
                            onValueChange={(v) =>
                              setOutgoingForm({ ...outgoingForm, status: v })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Done">
                                {translateLogbookStatus("Done", t)}
                              </SelectItem>
                              <SelectItem value="Ongoing">
                                {translateLogbookStatus("Ongoing", t)}
                              </SelectItem>
                              <SelectItem value="Returned">
                                {translateLogbookStatus("Returned", t)}
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.remarks")}</Label>
                          <Textarea
                            value={outgoingForm.remarks}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                remarks: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label>{t("logbook.columns.comment")}</Label>
                          <Textarea
                            value={outgoingForm.comment}
                            onChange={(e) =>
                              setOutgoingForm({
                                ...outgoingForm,
                                comment: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.attachments")}</Label>
                        <FileUploadField
                          id="outgoing-files"
                          multiple
                          onChange={handleFileUpload}
                          onClear={() => setUploadedFiles([])}
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt,.csv"
                          disabled={uploading}
                          selectedFiles={uploadedFiles}
                          buttonLabel={uploadButtonLabel}
                          description={uploadDescription}
                        />
                      </div>
                    </div>
                  )}
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setDialogOpen(false)}
                    >
                      {t("logbook.actions.cancel")}
                    </Button>
                    <Button
                      onClick={handleSave}
                      disabled={
                        saving ||
                        uploading ||
                        nextCodeLoading ||
                        (activeTab === "internal" &&
                          !internalForm.documentTitle.trim()) ||
                        (activeTab === "incoming" &&
                          !incomingForm.documentTitle.trim()) ||
                        (activeTab === "outgoing" &&
                          !outgoingForm.documentTitle.trim())
                      }
                    >
                      {saving
                        ? t("logbook.actions.saving")
                        : uploading
                          ? t("logbook.upload.uploading")
                          : nextCodeLoading
                            ? t("logbook.actions.preparing")
                            : t("logbook.actions.save")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      {/* Analytics Section */}
      {showCharts && (
        <DataTableCard>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">
                {t("logbook.analytics.overview")}
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCharts(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-2">
                <h4 className="font-medium">
                  {t("logbook.analytics.monthlyTrend")}
                </h4>
                <div className="space-y-1">
                  {stats.monthlyTrend.slice(-6).map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span>{item.month}</span>
                      <span className="font-medium">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium">
                  {t("logbook.analytics.statusDistribution")}
                </h4>
                <div className="space-y-1">
                  {stats.statusDistribution.map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span>{translateLogbookStatus(item.status, t)}</span>
                      <span className="font-medium">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h4 className="font-medium">
                  {t("logbook.analytics.documentTypes")}
                </h4>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {stats.documentTypes.slice(0, 5).map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span className="truncate">{item.type}</span>
                      <span className="font-medium">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </DataTableCard>
      )}

      {/* Enhanced Filters */}
      <DataTableFilters
        search={search}
        onSearchChange={setSearch}
        onSearch={() => {}}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        hasActiveFilters={Boolean(
          filterStatus || dateRange.start || dateRange.end,
        )}
        onClearFilters={() => {
          setFilterStatus("");
          setDateRange({ start: "", end: "" });
        }}
        filterContent={
          <>
            <FilterField label={t("logbook.columns.status")}>
              <Select
                value={filterStatus || "all"}
                onValueChange={(v) => setFilterStatus(v === "all" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("logbook.filters.statusPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("logbook.filters.allStatuses")}
                  </SelectItem>
                  {allStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {translateLogbookStatus(s, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label={t("logbook.filters.startDate")}>
              <Input
                type="date"
                value={dateRange.start}
                onChange={(e) =>
                  setDateRange((prev) => ({ ...prev, start: e.target.value }))
                }
              />
            </FilterField>
            <FilterField label={t("logbook.filters.endDate")}>
              <Input
                type="date"
                value={dateRange.end}
                onChange={(e) =>
                  setDateRange((prev) => ({ ...prev, end: e.target.value }))
                }
              />
            </FilterField>
          </>
        }
        visibleColumns={getCurrentVisibleCols()}
        onToggleColumn={toggleCol}
        columnLabels={columnLabels}
        searchPlaceholder={t("logbook.filters.searchPlaceholder")}
      >
        {selectedEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  {t("logbook.bulk.updateStatus")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {statusOptions.map((s) => (
                  <DropdownMenuCheckboxItem
                    key={s}
                    onClick={() => handleBulkAction("updateStatus", s)}
                  >
                    {translateLogbookStatus(s, t)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              {t("logbook.bulk.deleteSelected")}
            </Button>
          </div>
        )}
      </DataTableFilters>

      {/* Main Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          setActiveTab(value as LogbookType);
          setCurrentPage(1);
          setSelectedEntries([]);
        }}
      >
        <TabsList
          className={`grid w-full grid-cols-3 ${dashboardTabsListClassName}`}
        >
          <TabsTrigger
            value="internal"
            className={dashboardTabsTriggerClassName}
          >
            {t("logbook.tabs.internal")}
            <Badge variant="secondary" className="ml-1">
              {stats.tabCounts.internal}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="incoming"
            className={dashboardTabsTriggerClassName}
          >
            {t("logbook.tabs.incoming")}
            <Badge variant="secondary" className="ml-1">
              {stats.tabCounts.incoming}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="outgoing"
            className={dashboardTabsTriggerClassName}
          >
            {t("logbook.tabs.outgoing")}
            <Badge variant="secondary" className="ml-1">
              {stats.tabCounts.outgoing}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="internal" className="mt-4">
          <DataTableCard>
            {loading && <DataTableSkeleton rows={10} columns={11} />}
            <div className="min-w-0 overflow-hidden">
              <Table className={logbookTableClassName}>
                <TableHeader>
                  <TableRow>
                    {can(Permissions.LOGBOOK_MANAGE) && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[34px] text-center`}
                      >
                        <Checkbox
                          checked={allCurrentPageSelected}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedEntries(
                                dataItems.map((item) => item.id),
                              );
                            } else {
                              setSelectedEntries([]);
                            }
                          }}
                        />
                      </TableHead>
                    )}
                    {internalVisibleCols.code && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[128px] cursor-pointer`}
                        onClick={() => handleSort("code")}
                      >
                        {t("logbook.columns.code")} <SortIcon field="code" />
                      </TableHead>
                    )}
                    {internalVisibleCols.date && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("date")}
                      >
                        {t("logbook.columns.date")} <SortIcon field="date" />
                      </TableHead>
                    )}
                    {internalVisibleCols.time && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.time")}
                      </TableHead>
                    )}
                    {internalVisibleCols.documentTitle && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[25%] cursor-pointer`}
                        onClick={() => handleSort("documentTitle")}
                      >
                        {t("logbook.columns.documentTitle")}{" "}
                        <SortIcon field="documentTitle" />
                      </TableHead>
                    )}
                    {internalVisibleCols.documentType && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.documentType")}
                      </TableHead>
                    )}
                    {internalVisibleCols.releasedBy && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.releasedBy")}
                      </TableHead>
                    )}
                    {internalVisibleCols.receivedBy && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.receivedBy")}
                      </TableHead>
                    )}
                    {internalVisibleCols.status && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("status")}
                      >
                        {t("logbook.columns.status")}{" "}
                        <SortIcon field="status" />
                      </TableHead>
                    )}
                    {internalVisibleCols.remarks && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.remarks")}
                      </TableHead>
                    )}
                    {internalVisibleCols.attachments && (
                      <TableHead
                        className={`${logbookHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.attachments")}
                      </TableHead>
                    )}
                    {internalVisibleCols.actions && (
                      <TableHead className={logbookActionsHeaderClassName}>
                        {t("logbook.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataItems.length === 0 ? (
                    <TableEmptyState
                      colSpan={
                        Object.values(getCurrentVisibleCols()).filter(Boolean)
                          .length + (can(Permissions.LOGBOOK_MANAGE) ? 1 : 0)
                      }
                    />
                  ) : (
                    dataItems.map((item) => (
                      <TableRow key={item.id}>
                        {can(Permissions.LOGBOOK_MANAGE) && (
                          <TableCell
                            className={`${logbookCellClassName} text-center`}
                          >
                            <Checkbox
                              checked={selectedEntries.includes(item.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedEntries((prev) => [
                                    ...prev,
                                    item.id,
                                  ]);
                                } else {
                                  setSelectedEntries((prev) =>
                                    prev.filter((id) => id !== item.id),
                                  );
                                }
                              }}
                            />
                          </TableCell>
                        )}
                        {internalVisibleCols.code && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-all">
                              {item.code}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.date && (
                          <TableCell className={logbookCompactCellClassName}>
                            <span className="truncate">
                              {formatDate(item.date)}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.time && (
                          <TableCell
                            className={`${logbookCompactCellClassName} hidden xl:table-cell`}
                          >
                            <span className="truncate">{item.time}</span>
                          </TableCell>
                        )}
                        {internalVisibleCols.documentTitle && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-words">
                              {item.documentTitle}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.documentType && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {item.documentType || "-"}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.releasedBy && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {"releasedBy" in item
                                ? (item as any).releasedBy || "-"
                                : "-"}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.receivedBy && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.receivedBy || "-"}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.status && (
                          <TableCell className={logbookCompactCellClassName}>
                            {statusBadge(item.status, t)}
                          </TableCell>
                        )}
                        {internalVisibleCols.remarks && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.remarks || "-"}
                            </span>
                          </TableCell>
                        )}
                        {internalVisibleCols.attachments && (
                          <TableCell
                            className={`${logbookCellClassName} hidden xl:table-cell`}
                          >
                            {renderAttachmentLinks(item.attachmentLinks, t)}
                          </TableCell>
                        )}
                        {internalVisibleCols.actions && (
                          <TableCell className={logbookActionsCellClassName}>
                            <div className="flex justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 action-icon-button"
                                onClick={() => openView(item)}
                                aria-label={t("logbook.actions.view")}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {renderTrackingActions(item.code)}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button"
                                  onClick={() => openEdit(item)}
                                  aria-label={t("logbook.actions.edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button-delete"
                                  onClick={() => setDeleteId(item.id)}
                                  aria-label={t("logbook.actions.delete")}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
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
              onPageSizeChange={setPageSize}
            />
          </DataTableCard>
        </TabsContent>

        <TabsContent value="incoming" className="mt-4">
          <DataTableCard>
            {loading && <DataTableSkeleton rows={10} columns={13} />}
            <div className="min-w-0 overflow-hidden">
              <Table className={logbookTableClassName}>
                <TableHeader>
                  <TableRow>
                    {can(Permissions.LOGBOOK_MANAGE) && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[34px] text-center`}
                      >
                        <Checkbox
                          checked={allCurrentPageSelected}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedEntries(
                                dataItems.map((item) => item.id),
                              );
                            } else {
                              setSelectedEntries([]);
                            }
                          }}
                        />
                      </TableHead>
                    )}
                    {incomingVisibleCols.code && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[128px] cursor-pointer`}
                        onClick={() => handleSort("code")}
                      >
                        {t("logbook.columns.code")} <SortIcon field="code" />
                      </TableHead>
                    )}
                    {incomingVisibleCols.date && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("date")}
                      >
                        {t("logbook.columns.date")} <SortIcon field="date" />
                      </TableHead>
                    )}
                    {incomingVisibleCols.time && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.time")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.documentTitle && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[24%] cursor-pointer`}
                        onClick={() => handleSort("documentTitle")}
                      >
                        {t("logbook.columns.documentTitle")}{" "}
                        <SortIcon field="documentTitle" />
                      </TableHead>
                    )}
                    {incomingVisibleCols.documentType && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.documentType")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.amount && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.amount")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.source && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.source")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.receivedBy && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.receivedBy")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.releasedTo && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.releasedTo")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.status && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("status")}
                      >
                        {t("logbook.columns.status")}{" "}
                        <SortIcon field="status" />
                      </TableHead>
                    )}
                    {incomingVisibleCols.remarks && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.remarks")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.proofLink && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.proofLink")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.attachments && (
                      <TableHead
                        className={`${logbookHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.attachments")}
                      </TableHead>
                    )}
                    {incomingVisibleCols.actions && (
                      <TableHead className={logbookActionsHeaderClassName}>
                        {t("logbook.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataItems.length === 0 ? (
                    <TableEmptyState
                      colSpan={
                        Object.values(getCurrentVisibleCols()).filter(Boolean)
                          .length + (can(Permissions.LOGBOOK_MANAGE) ? 1 : 0)
                      }
                    />
                  ) : (
                    dataItems.map((item) => (
                      <TableRow key={item.id}>
                        {can(Permissions.LOGBOOK_MANAGE) && (
                          <TableCell
                            className={`${logbookCellClassName} text-center`}
                          >
                            <Checkbox
                              checked={selectedEntries.includes(item.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedEntries((prev) => [
                                    ...prev,
                                    item.id,
                                  ]);
                                } else {
                                  setSelectedEntries((prev) =>
                                    prev.filter((id) => id !== item.id),
                                  );
                                }
                              }}
                            />
                          </TableCell>
                        )}
                        {incomingVisibleCols.code && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-all">
                              {item.code}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.date && (
                          <TableCell className={logbookCompactCellClassName}>
                            <span className="truncate">
                              {formatDate(item.date)}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.time && (
                          <TableCell
                            className={`${logbookCompactCellClassName} hidden xl:table-cell`}
                          >
                            <span className="truncate">{item.time}</span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.documentTitle && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-words">
                              {item.documentTitle}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.documentType && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {item.documentType || "-"}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.amount && (
                          <TableCell
                            className={`${logbookCompactCellClassName} hidden xl:table-cell`}
                          >
                            {formatAmount(
                              "amount" in item ? (item as any).amount : null,
                            )}
                          </TableCell>
                        )}
                        {incomingVisibleCols.source && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {(item as any).source || "-"}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.receivedBy && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.receivedBy || "-"}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.releasedTo && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="line-clamp-2">
                              {(item as any).releasedTo || "-"}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.status && (
                          <TableCell className={logbookCompactCellClassName}>
                            {statusBadge(item.status, t)}
                          </TableCell>
                        )}
                        {incomingVisibleCols.remarks && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.remarks || "-"}
                            </span>
                          </TableCell>
                        )}
                        {incomingVisibleCols.proofLink && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            {(item as any).proofLink ? (
                              <a
                                href={(item as any).proofLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline truncate block"
                              >
                                {(item as any).proofLink}
                              </a>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                        )}
                        {incomingVisibleCols.attachments && (
                          <TableCell
                            className={`${logbookCellClassName} hidden xl:table-cell`}
                          >
                            {renderAttachmentLinks(item.attachmentLinks, t)}
                          </TableCell>
                        )}
                        {incomingVisibleCols.actions && (
                          <TableCell className={logbookActionsCellClassName}>
                            <div className="flex justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 action-icon-button"
                                onClick={() => openView(item)}
                                aria-label={t("logbook.actions.view")}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {renderTrackingActions(item.code)}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button"
                                  onClick={() => openEdit(item)}
                                  aria-label={t("logbook.actions.edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button-delete"
                                  onClick={() => setDeleteId(item.id)}
                                  aria-label={t("logbook.actions.delete")}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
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
              onPageSizeChange={setPageSize}
            />
          </DataTableCard>
        </TabsContent>

        <TabsContent value="outgoing" className="mt-4">
          <DataTableCard>
            {loading && <DataTableSkeleton rows={10} columns={14} />}
            <div className="min-w-0 overflow-hidden">
              <Table className={logbookTableClassName}>
                <TableHeader>
                  <TableRow>
                    {can(Permissions.LOGBOOK_MANAGE) && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[34px] text-center`}
                      >
                        <Checkbox
                          checked={allCurrentPageSelected}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedEntries(
                                dataItems.map((item) => item.id),
                              );
                            } else {
                              setSelectedEntries([]);
                            }
                          }}
                        />
                      </TableHead>
                    )}
                    {outgoingVisibleCols.code && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[128px] cursor-pointer`}
                        onClick={() => handleSort("code")}
                      >
                        {t("logbook.columns.code")} <SortIcon field="code" />
                      </TableHead>
                    )}
                    {outgoingVisibleCols.date && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("date")}
                      >
                        {t("logbook.columns.date")} <SortIcon field="date" />
                      </TableHead>
                    )}
                    {outgoingVisibleCols.time && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.time")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.documentTitle && (
                      <TableHead
                        className={`${logbookHeaderClassName} w-[24%] cursor-pointer`}
                        onClick={() => handleSort("documentTitle")}
                      >
                        {t("logbook.columns.documentTitle")}{" "}
                        <SortIcon field="documentTitle" />
                      </TableHead>
                    )}
                    {outgoingVisibleCols.amount && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.amount")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.documentType && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.documentType")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.releasedBy && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.releasedBy")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.checkAda && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.checkAda")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.dateReleasedCheck && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.dateReleased")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.receivedBy && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.receivedBy")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.status && (
                      <TableHead
                        className={`${logbookCompactHeaderClassName} cursor-pointer`}
                        onClick={() => handleSort("status")}
                      >
                        {t("logbook.columns.status")}{" "}
                        <SortIcon field="status" />
                      </TableHead>
                    )}
                    {outgoingVisibleCols.remarks && (
                      <TableHead className={logbookHeaderClassName}>
                        {t("logbook.columns.remarks")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.comment && (
                      <TableHead className={logbookSecondaryHeaderClassName}>
                        {t("logbook.columns.comment")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.attachments && (
                      <TableHead
                        className={`${logbookHeaderClassName} hidden xl:table-cell`}
                      >
                        {t("logbook.columns.attachments")}
                      </TableHead>
                    )}
                    {outgoingVisibleCols.actions && (
                      <TableHead className={logbookActionsHeaderClassName}>
                        {t("logbook.columns.actions")}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dataItems.length === 0 ? (
                    <TableEmptyState
                      colSpan={
                        Object.values(getCurrentVisibleCols()).filter(Boolean)
                          .length + (can(Permissions.LOGBOOK_MANAGE) ? 1 : 0)
                      }
                    />
                  ) : (
                    dataItems.map((item) => (
                      <TableRow key={item.id}>
                        {can(Permissions.LOGBOOK_MANAGE) && (
                          <TableCell
                            className={`${logbookCellClassName} text-center`}
                          >
                            <Checkbox
                              checked={selectedEntries.includes(item.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedEntries((prev) => [
                                    ...prev,
                                    item.id,
                                  ]);
                                } else {
                                  setSelectedEntries((prev) =>
                                    prev.filter((id) => id !== item.id),
                                  );
                                }
                              }}
                            />
                          </TableCell>
                        )}
                        {outgoingVisibleCols.code && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-all">
                              {item.code}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.date && (
                          <TableCell className={logbookCompactCellClassName}>
                            <span className="truncate">
                              {formatDate(item.date)}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.time && (
                          <TableCell
                            className={`${logbookCompactCellClassName} hidden xl:table-cell`}
                          >
                            <span className="truncate">{item.time}</span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.documentTitle && (
                          <TableCell className={logbookCellClassName}>
                            <span className="line-clamp-2 break-words">
                              {item.documentTitle}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.amount && (
                          <TableCell
                            className={`${logbookCompactCellClassName} hidden xl:table-cell`}
                          >
                            {formatAmount(
                              "amount" in item ? (item as any).amount : null,
                            )}
                          </TableCell>
                        )}
                        {outgoingVisibleCols.documentType && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {item.documentType || "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.releasedBy && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {"releasedBy" in item
                                ? (item as any).releasedBy || "-"
                                : "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.checkAda && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {(item as any).checkAda || "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.dateReleasedCheck && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {(item as any).dateReleasedCheck
                                ? formatDate((item as any).dateReleasedCheck)
                                : "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.receivedBy && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.receivedBy || "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.status && (
                          <TableCell className={logbookCompactCellClassName}>
                            {statusBadge(item.status, t)}
                          </TableCell>
                        )}
                        {outgoingVisibleCols.remarks && (
                          <TableCell className={logbookTextCellClassName}>
                            <span className="block truncate">
                              {item.remarks || "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.comment && (
                          <TableCell className={logbookSecondaryCellClassName}>
                            <span className="block truncate">
                              {(item as any).comment || "-"}
                            </span>
                          </TableCell>
                        )}
                        {outgoingVisibleCols.attachments && (
                          <TableCell
                            className={`${logbookCellClassName} hidden xl:table-cell`}
                          >
                            {renderAttachmentLinks(item.attachmentLinks, t)}
                          </TableCell>
                        )}
                        {outgoingVisibleCols.actions && (
                          <TableCell className={logbookActionsCellClassName}>
                            <div className="flex justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 action-icon-button"
                                onClick={() => openView(item)}
                                aria-label={t("logbook.actions.view")}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {renderTrackingActions(item.code)}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button"
                                  onClick={() => openEdit(item)}
                                  aria-label={t("logbook.actions.edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                              )}
                              {can(Permissions.LOGBOOK_MANAGE) && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 action-icon-button-delete"
                                  onClick={() => setDeleteId(item.id)}
                                  aria-label={t("logbook.actions.delete")}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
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
              onPageSizeChange={setPageSize}
            />
          </DataTableCard>
        </TabsContent>
      </Tabs>

      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) {
            setEditItem(null);
            setUploadedFiles([]);
          }
        }}
      >
        <DialogContent className={logbookDialogContentClassName}>
          <DialogHeader>
            <DialogTitle>
              {t("logbook.dialog.editTitle", {
                type: getTabEntryLabel(activeTab, t),
              })}
            </DialogTitle>
            <DialogDescription>
              {t("logbook.dialog.editDescription", {
                type: getTabEntryLabelLower(activeTab, t),
              })}
            </DialogDescription>
          </DialogHeader>
          {editItem && (
            <>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="grid gap-2">
                    <Label>{t("logbook.columns.code")}</Label>
                    <Input
                      value={editItem.code}
                      onChange={(e) =>
                        setEditItem({ ...editItem, code: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>{t("logbook.columns.date")}</Label>
                    <Input
                      type="date"
                      value={editItem.date ? editItem.date.split("T")[0] : ""}
                      onChange={(e) =>
                        setEditItem({ ...editItem, date: e.target.value })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>{t("logbook.columns.time")}</Label>
                    <Input
                      type="time"
                      step="1"
                      value={editItem.time || ""}
                      onChange={(e) =>
                        setEditItem({ ...editItem, time: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>{t("logbook.columns.documentTitle")}</Label>
                  <Textarea
                    value={editItem.documentTitle}
                    onChange={(e) =>
                      setEditItem({
                        ...editItem,
                        documentTitle: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label>{t("logbook.columns.documentType")}</Label>
                  <Input
                    value={editItem.documentType || ""}
                    onChange={(e) =>
                      setEditItem({ ...editItem, documentType: e.target.value })
                    }
                  />
                </div>
                {activeTab === "internal" && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="grid gap-2">
                      <Label>{t("logbook.columns.releasedBy")}</Label>
                      <Input
                        value={editItem.releasedBy || ""}
                        onChange={(e) =>
                          setEditItem({
                            ...editItem,
                            releasedBy: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>{t("logbook.columns.receivedBy")}</Label>
                      <Input
                        value={editItem.receivedBy || ""}
                        onChange={(e) =>
                          setEditItem({
                            ...editItem,
                            receivedBy: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>{t("logbook.columns.status")}</Label>
                      <Select
                        value={editItem.status}
                        onValueChange={(v) =>
                          setEditItem({ ...editItem, status: v })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Ongoing">
                            {translateLogbookStatus("Ongoing", t)}
                          </SelectItem>
                          <SelectItem value="Done">
                            {translateLogbookStatus("Done", t)}
                          </SelectItem>
                          <SelectItem value="Returned">
                            {translateLogbookStatus("Returned", t)}
                          </SelectItem>
                          <SelectItem value="Cancelled">
                            {translateLogbookStatus("Cancelled", t)}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
                {activeTab === "incoming" && (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.amount")}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={editItem.amount ?? ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              amount: e.target.value
                                ? parseFloat(e.target.value)
                                : null,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.source")}</Label>
                        <Input
                          value={editItem.source || ""}
                          onChange={(e) =>
                            setEditItem({ ...editItem, source: e.target.value })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.form.proofLink")}</Label>
                        <Input
                          value={editItem.proofLink || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              proofLink: e.target.value,
                            })
                          }
                          placeholder={t("logbook.form.proofLinkPlaceholder")}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.receivedBy")}</Label>
                        <Input
                          value={editItem.receivedBy || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              receivedBy: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.releasedTo")}</Label>
                        <Input
                          value={editItem.releasedTo || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              releasedTo: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.status")}</Label>
                        <Select
                          value={editItem.status}
                          onValueChange={(v) =>
                            setEditItem({ ...editItem, status: v })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Received">
                              {translateLogbookStatus("Received", t)}
                            </SelectItem>
                            <SelectItem value="Returned">
                              {translateLogbookStatus("Returned", t)}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </>
                )}
                {activeTab === "outgoing" && (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.amount")}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={editItem.amount ?? ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              amount: e.target.value
                                ? parseFloat(e.target.value)
                                : null,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.checkAda")}</Label>
                        <Input
                          value={editItem.checkAda || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              checkAda: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.dateReleasedCheck")}</Label>
                        <Input
                          type="date"
                          value={
                            editItem.dateReleasedCheck
                              ? editItem.dateReleasedCheck.split("T")[0]
                              : ""
                          }
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              dateReleasedCheck: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.releasedBy")}</Label>
                        <Input
                          value={editItem.releasedBy || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              releasedBy: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.receivedBy")}</Label>
                        <Input
                          value={editItem.receivedBy || ""}
                          onChange={(e) =>
                            setEditItem({
                              ...editItem,
                              receivedBy: e.target.value,
                            })
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>{t("logbook.columns.status")}</Label>
                        <Select
                          value={editItem.status}
                          onValueChange={(v) =>
                            setEditItem({ ...editItem, status: v })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Ongoing">
                              {translateLogbookStatus("Ongoing", t)}
                            </SelectItem>
                            <SelectItem value="Done">
                              {translateLogbookStatus("Done", t)}
                            </SelectItem>
                            <SelectItem value="Returned">
                              {translateLogbookStatus("Returned", t)}
                            </SelectItem>
                            <SelectItem value="Cancelled">
                              {translateLogbookStatus("Cancelled", t)}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </>
                )}
                {activeTab === "outgoing" && (
                  <div className="grid gap-2">
                    <Label>{t("logbook.columns.comment")}</Label>
                    <Textarea
                      value={editItem.comment || ""}
                      onChange={(e) =>
                        setEditItem({ ...editItem, comment: e.target.value })
                      }
                    />
                  </div>
                )}
                <div className="grid gap-2">
                  <Label>{t("logbook.columns.remarks")}</Label>
                  <Textarea
                    value={editItem.remarks || ""}
                    onChange={(e) =>
                      setEditItem({ ...editItem, remarks: e.target.value })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label>{t("logbook.columns.attachments")}</Label>
                  {Array.isArray(editItem.attachmentLinks) &&
                    editItem.attachmentLinks.length > 0 && (
                      <div className="mb-2 space-y-1.5">
                        {editItem.attachmentLinks.map(
                          (link: string, index: number) => (
                            <div
                              key={`${link}-${index}`}
                              className="flex min-w-0 items-center gap-2 rounded-md border bg-background px-2.5 py-2 text-sm"
                            >
                              <Paperclip className="h-4 w-4 shrink-0 text-primary" />
                              <a
                                href={buildLogbookAttachmentHref(link)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-w-0 flex-1 truncate font-medium text-primary hover:underline"
                              >
                                {t("logbook.attachments.fileNumber", {
                                  number: index + 1,
                                })}
                              </a>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                                onClick={() =>
                                  setEditItem({
                                    ...editItem,
                                    attachmentLinks:
                                      editItem.attachmentLinks.filter(
                                        (_: string, i: number) => i !== index,
                                      ),
                                  })
                                }
                                aria-label={t("logbook.attachments.remove")}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                  <FileUploadField
                    id="edit-logbook-files"
                    multiple
                    onChange={handleFileUpload}
                    onClear={() => setUploadedFiles([])}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt,.csv"
                    disabled={uploading}
                    selectedFiles={uploadedFiles}
                    buttonLabel={uploadButtonLabel}
                    description={uploadDescription}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setEditDialogOpen(false)}
                >
                  {t("logbook.actions.cancel")}
                </Button>
                <Button onClick={handleEdit} disabled={saving || uploading}>
                  {saving
                    ? t("logbook.actions.saving")
                    : uploading
                      ? t("logbook.upload.uploading")
                      : t("logbook.actions.saveChanges")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* View Entry Dialog */}
      <Dialog
        open={viewDialogOpen}
        onOpenChange={(open) => {
          setViewDialogOpen(open);
          if (!open) setViewItem(null);
        }}
      >
        <DialogContent className={logbookDialogContentClassName}>
          <DialogHeader>
            <DialogTitle>
              {t("logbook.dialog.entryDetails", { code: viewItem?.code || "" })}
            </DialogTitle>
            <DialogDescription>
              {t("logbook.dialog.viewDescription", {
                type: getTabEntryLabelLower(activeTab, t),
              })}
            </DialogDescription>
          </DialogHeader>
          {viewItem && (
            <div className="grid gap-4 py-4 text-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="grid gap-2">
                  <span className="font-medium text-muted-foreground">
                    {t("logbook.columns.code")}
                  </span>
                  <p>{viewItem.code || EMPTY_VALUE}</p>
                </div>
                <div className="grid gap-2">
                  <span className="font-medium text-muted-foreground">
                    {t("logbook.columns.date")}
                  </span>
                  <p>
                    {viewItem.date ? formatDate(viewItem.date) : EMPTY_VALUE}
                  </p>
                </div>
                <div className="grid gap-2">
                  <span className="font-medium text-muted-foreground">
                    {t("logbook.columns.time")}
                  </span>
                  <p>{viewItem.time || EMPTY_VALUE}</p>
                </div>
                <div className="grid gap-2">
                  <span className="font-medium text-muted-foreground">
                    {t("logbook.columns.status")}
                  </span>
                  <p>{statusBadge(viewItem.status, t)}</p>
                </div>
              </div>
              <div className="grid gap-2">
                <span className="font-medium text-muted-foreground">
                  {t("logbook.columns.documentTitle")}
                </span>
                <p className="whitespace-pre-wrap">
                  {viewItem.documentTitle || EMPTY_VALUE}
                </p>
              </div>
              <div className="grid gap-2">
                <span className="font-medium text-muted-foreground">
                  {t("logbook.columns.documentType")}
                </span>
                <p>{viewItem.documentType || EMPTY_VALUE}</p>
              </div>
              {activeTab === "internal" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <span className="font-medium text-muted-foreground">
                      {t("logbook.columns.releasedBy")}
                    </span>
                    <p>{viewItem.releasedBy || EMPTY_VALUE}</p>
                  </div>
                  <div className="grid gap-2">
                    <span className="font-medium text-muted-foreground">
                      {t("logbook.columns.receivedBy")}
                    </span>
                    <p>{viewItem.receivedBy || EMPTY_VALUE}</p>
                  </div>
                </div>
              )}
              {activeTab === "incoming" && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.amount")}
                      </span>
                      <p>{formatAmount(viewItem.amount)}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.source")}
                      </span>
                      <p>{viewItem.source || EMPTY_VALUE}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.receivedBy")}
                      </span>
                      <p>{viewItem.receivedBy || EMPTY_VALUE}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.releasedTo")}
                      </span>
                      <p>{viewItem.releasedTo || EMPTY_VALUE}</p>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <span className="font-medium text-muted-foreground">
                      {t("logbook.form.proofLink")}
                    </span>
                    <p>
                      {viewItem.proofLink ? (
                        <a
                          href={viewItem.proofLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline break-all"
                        >
                          {viewItem.proofLink}
                        </a>
                      ) : (
                        EMPTY_VALUE
                      )}
                    </p>
                  </div>
                </>
              )}
              {activeTab === "outgoing" && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.amount")}
                      </span>
                      <p>{formatAmount(viewItem.amount)}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.checkAda")}
                      </span>
                      <p>{viewItem.checkAda || EMPTY_VALUE}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.dateReleasedCheck")}
                      </span>
                      <p>
                        {viewItem.dateReleasedCheck
                          ? formatDate(viewItem.dateReleasedCheck)
                          : EMPTY_VALUE}
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.releasedBy")}
                      </span>
                      <p>{viewItem.releasedBy || EMPTY_VALUE}</p>
                    </div>
                    <div className="grid gap-2">
                      <span className="font-medium text-muted-foreground">
                        {t("logbook.columns.receivedBy")}
                      </span>
                      <p>{viewItem.receivedBy || EMPTY_VALUE}</p>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <span className="font-medium text-muted-foreground">
                      {t("logbook.columns.comment")}
                    </span>
                    <p className="whitespace-pre-wrap">
                      {viewItem.comment || EMPTY_VALUE}
                    </p>
                  </div>
                </>
              )}
              <div className="grid gap-2">
                <span className="font-medium text-muted-foreground">
                  {t("logbook.columns.remarks")}
                </span>
                <p className="whitespace-pre-wrap">
                  {viewItem.remarks || EMPTY_VALUE}
                </p>
              </div>
              <div className="grid gap-2">
                <span className="font-medium text-muted-foreground">
                  {t("logbook.attachments.count", {
                    count: Array.isArray(viewItem.attachmentLinks)
                      ? viewItem.attachmentLinks.length
                      : 0,
                  })}
                </span>
                {renderAttachmentLinks(viewItem.attachmentLinks, t, false)}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setViewDialogOpen(false)}
                >
                  {t("logbook.actions.close")}
                </Button>
                {isTrackableDocumentCode(viewItem.code || "") && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleOpenTracking(viewItem.code)}
                    >
                      <History className="mr-2 h-4 w-4" />
                      {t("logbook.actions.trackDocument")}
                    </Button>
                    <Button
                      onClick={() => {
                        setQrDocumentNo(viewItem.code);
                        setShowQrTemplate(true);
                      }}
                    >
                      <QrCode className="mr-2 h-4 w-4" />
                      {t("logbook.actions.qrTemplate")}
                    </Button>
                  </>
                )}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Duplicate Entries Modal */}
      <Dialog open={duplicateModalOpen} onOpenChange={setDuplicateModalOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-4xl max-h-[80vh] overflow-hidden p-0 flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b">
            <DialogTitle>
              {t("logbook.duplicates.title", {
                count: duplicateEntries.length,
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-6 pb-6">
            <div className="space-y-4 min-w-0 pt-4">
              <p className="text-sm text-muted-foreground">
                {t("logbook.duplicates.description")}
              </p>
              <div className="space-y-4">
                {duplicateEntries.map((group, groupIdx) => (
                  <div
                    key={groupIdx}
                    className="border rounded-lg overflow-hidden"
                  >
                    <div className="bg-muted px-4 py-2 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate min-w-0">
                        {group.title}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {t("logbook.duplicates.entriesCount", {
                          count: group.entries.length,
                        })}
                      </span>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[28%] text-xs">
                              {t("logbook.columns.code")}
                            </TableHead>
                            <TableHead className="w-[22%] text-xs">
                              {t("logbook.columns.date")}
                            </TableHead>
                            <TableHead className="w-[18%] text-xs hidden sm:table-cell">
                              {t("logbook.columns.time")}
                            </TableHead>
                            <TableHead className="w-[18%] text-xs">
                              {t("logbook.columns.status")}
                            </TableHead>
                            <TableHead className="w-[14%] text-xs text-right sm:text-left">
                              {t("logbook.columns.actions")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {group.entries.map((entry) => (
                            <TableRow key={entry.id}>
                              <TableCell className="text-xs font-medium truncate max-w-0">
                                <span className="block truncate">
                                  {entry.code}
                                </span>
                              </TableCell>
                              <TableCell className="text-xs truncate max-w-0">
                                <span className="block truncate">
                                  {formatDate(entry.date)}
                                </span>
                              </TableCell>
                              <TableCell className="text-xs hidden sm:table-cell">
                                {entry.time}
                              </TableCell>
                              <TableCell>
                                {statusBadge(entry.status, t)}
                              </TableCell>
                              <TableCell>
                                <div className="flex gap-1 justify-end sm:justify-start">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openEdit(entry)}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openView(entry)}
                                  >
                                    <Eye className="h-3 w-3" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Analytics Modal */}
      <Dialog open={analyticsModalOpen} onOpenChange={setAnalyticsModalOpen}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("logbook.analytics.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-6">
            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Monthly Trend */}
              <div className="border rounded-lg p-4">
                <h3 className="font-semibold mb-4">
                  {t("logbook.analytics.monthlyTrend")}
                </h3>
                <div className="space-y-2">
                  {stats.monthlyTrend.slice(-6).map((month) => (
                    <div
                      key={month.month}
                      className="flex justify-between items-center"
                    >
                      <span className="text-sm">{month.month}</span>
                      <div className="flex items-center gap-2">
                        <div className="w-32 bg-muted rounded-full h-2">
                          <div
                            className={`bg-blue-500 h-2 rounded-full ${minPercentWidthClass((month.count / Math.max(...stats.monthlyTrend.map((m) => m.count))) * 100)}`}
                          />
                        </div>
                        <span className="text-sm font-medium">
                          {month.count}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Status Distribution */}
              <div className="border rounded-lg p-4">
                <h3 className="font-semibold mb-4">
                  {t("logbook.analytics.statusDistribution")}
                </h3>
                <div className="space-y-2">
                  {stats.statusDistribution.map((status) => (
                    <div
                      key={status.status}
                      className="flex justify-between items-center"
                    >
                      <span className="text-sm">
                        {statusBadge(status.status, t)}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="w-32 bg-muted rounded-full h-2">
                          <div
                            className={`bg-green-500 h-2 rounded-full ${minPercentWidthClass((status.count / Math.max(...stats.statusDistribution.map((s) => s.count))) * 100)}`}
                          />
                        </div>
                        <span className="text-sm font-medium">
                          {status.count}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Document Types */}
              <div className="border rounded-lg p-4">
                <h3 className="font-semibold mb-4">
                  {t("logbook.analytics.documentTypes")}
                </h3>
                <div className="space-y-2">
                  {stats.documentTypes.slice(0, 8).map((type) => (
                    <div
                      key={type.type}
                      className="flex justify-between items-center"
                    >
                      <span className="text-sm truncate max-w-[150px]">
                        {type.type}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="w-32 bg-muted rounded-full h-2">
                          <div
                            className={`bg-purple-500 h-2 rounded-full ${minPercentWidthClass((type.count / Math.max(...stats.documentTypes.map((t) => t.count))) * 100)}`}
                          />
                        </div>
                        <span className="text-sm font-medium">
                          {type.count}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary Stats */}
              <div className="border rounded-lg p-4">
                <h3 className="font-semibold mb-4">
                  {t("logbook.analytics.summaryStatistics")}
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t("logbook.analytics.internalEntries")}
                    </span>
                    <span className="text-sm font-medium">
                      {stats.tabCounts.internal}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t("logbook.analytics.incomingEntries")}
                    </span>
                    <span className="text-sm font-medium">
                      {stats.tabCounts.incoming}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t("logbook.analytics.outgoingEntries")}
                    </span>
                    <span className="text-sm font-medium">
                      {stats.tabCounts.outgoing}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t("logbook.analytics.doneReceived")}
                    </span>
                    <span className="text-sm font-medium">
                      {stats.internalDone + stats.incomingReceived}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t("logbook.analytics.ongoingOther")}
                    </span>
                    <span className="text-sm font-medium">
                      {stats.totalEntries -
                        (stats.internalDone + stats.incomingReceived)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setAnalyticsModalOpen(false)}
              >
                {t("logbook.actions.close")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showQrTemplate} onOpenChange={setShowQrTemplate}>
        <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] p-0 flex flex-col">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>{t("logbook.qr.previewTitle")}</DialogTitle>
          </DialogHeader>
          {qrDocumentNo && (
            <>
              <div className="px-4">
                <iframe
                  ref={qrIframeRef}
                  src={`/tracker/qr-template?doc=${encodeURIComponent(qrDocumentNo)}`}
                  className={`block w-full border-0 overflow-hidden ${pixelHeightClass(qrTemplateHeight)}`}
                  scrolling="no"
                  onLoad={() => {
                    resizeQrIframeToContent();
                    setTimeout(resizeQrIframeToContent, 200);
                  }}
                />
              </div>
              <DialogFooter className="gap-2 p-4 pt-2 border-t">
                <Button
                  variant="outline"
                  onClick={handleDownloadQr}
                  disabled={downloadingQr}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {t("logbook.qr.downloadPng")}
                </Button>
                <Button
                  onClick={() => qrIframeRef.current?.contentWindow?.print()}
                >
                  <Printer className="mr-2 h-4 w-4" />
                  {t("logbook.qr.printSlip")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog
        open={!!deleteId}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("logbook.delete.title")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("logbook.delete.description")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteId(null)}
              disabled={deleting}
            >
              {t("logbook.actions.cancel")}
            </Button>
            <Button
              onClick={handleDeleteEntry}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting
                ? t("logbook.actions.deleting")
                : t("logbook.actions.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("logbook.delete.bulkTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("logbook.delete.bulkDescription", {
                count: selectedEntries.length,
              })}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkDeleteOpen(false)}
              disabled={saving}
            >
              {t("logbook.actions.cancel")}
            </Button>
            <Button
              onClick={() => handleBulkAction("delete")}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {saving
                ? t("logbook.actions.deleting")
                : t("logbook.actions.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
