"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Archive,
  BellRing,
  Edit3,
  Eye,
  FileArchive,
  FileText,
  Mail,
  Megaphone,
  Plus,
  Send,
  Trash2,
  Download,
} from "lucide-react";
import { PageLayout } from "@/components/layout/page-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import {
  DataTableCard,
  DataTableFilters,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import { useTranslation } from "@/hooks/use-translation";
import {
  translateAnnouncementChannel,
  translateAnnouncementStatus,
  translateDeliveryStatus,
} from "@/lib/announcement-i18n";

interface Announcement {
  id: string;
  title: string;
  content: string;
  attachmentName: string | null;
  attachmentUrl: string | null;
  channels: string[];
  status: string;
  delivery: { channel: string; status: string }[];
  createdByName: string;
  createdAt: string;
}

interface AnnouncementListClientProps {
  announcements: Announcement[];
  totalCount: number;
  publishedCount: number;
  draftCount: number;
  archivedCount: number;
  onDashboardCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  searchParams: Record<string, string | undefined>;
  canManage: boolean;
  tableReady: boolean;
  deliveryConfig: {
    emailReady: boolean;
    emailMessage: string | null;
  } | null;
}

const CHANNEL_OPTIONS = [
  { key: "IN_APP", labelKey: "announcements.channel.inApp", icon: BellRing },
  { key: "EMAIL", labelKey: "announcements.channel.email", icon: Mail },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function AnnouncementListClient({
  announcements: initialAnnouncements,
  totalCount,
  publishedCount,
  draftCount,
  archivedCount,
  onDashboardCount,
  totalPages,
  currentPage,
  pageSize,
  searchParams,
  canManage,
  tableReady,
  deliveryConfig,
}: AnnouncementListClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [search, setSearch] = useState(searchParams.search || "");
  const [showFilters, setShowFilters] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<Announcement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [channels, setChannels] = useState<string[]>(["IN_APP"]);
  const [status, setStatus] = useState("PUBLISHED");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    title: true,
    status: true,
    channels: true,
    delivery: true,
    postedBy: true,
    updated: true,
  });

  const statusFilter = searchParams.status || "all";
  const channelFilter = searchParams.channel || "all";
  const sortField =
    (searchParams.sort as "title" | "status" | "createdByName" | "createdAt") ||
    "createdAt";
  const sortOrder = searchParams.order === "asc" ? "asc" : "desc";

  const kpiCards = [
    {
      title: t("announcements.kpi.total"),
      value: totalCount,
      icon: Megaphone,
      ...KPI_COLORS.total,
    },
    {
      title: t("announcements.status.published"),
      value: publishedCount,
      icon: BellRing,
      ...KPI_COLORS.green,
    },
    {
      title: t("announcements.kpi.drafts"),
      value: draftCount,
      icon: FileText,
      ...KPI_COLORS.warning,
    },
    {
      title: t("announcements.status.archived"),
      value: archivedCount,
      icon: FileArchive,
      ...KPI_COLORS.blue,
    },
    {
      title: t("announcements.kpi.onDashboard"),
      value: onDashboardCount,
      icon: Eye,
      ...KPI_COLORS.purple,
    },
  ];

  useEffect(() => {
    setAnnouncements(initialAnnouncements);
    setSelectedIds([]);
  }, [initialAnnouncements]);

  useEffect(() => {
    setSearch(searchParams.search || "");
  }, [searchParams.search]);

  const buildUrl = (params: Record<string, string>) => {
    const sp = new URLSearchParams();
    const merged = { ...searchParams, ...params };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && v !== "") sp.set(k, v);
    });
    return `/announcements?${sp.toString()}`;
  };

  const allVisibleSelected =
    announcements.length > 0 &&
    announcements.every((item) => selectedIds.includes(item.id));

  const toggleSelectAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedIds(
        Array.from(
          new Set([...selectedIds, ...announcements.map((item) => item.id)]),
        ),
      );
      return;
    }
    setSelectedIds((prev) =>
      prev.filter((id) => !announcements.some((item) => item.id === id)),
    );
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked
        ? Array.from(new Set([...prev, id]))
        : prev.filter((value) => value !== id),
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setContent("");
    setChannels(["IN_APP"]);
    setStatus("PUBLISHED");
    setAttachment(null);
    setRemoveAttachment(false);
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (announcement: Announcement) => {
    setEditingId(announcement.id);
    setTitle(announcement.title);
    setContent(announcement.content);
    setChannels(
      announcement.channels.length > 0 ? announcement.channels : ["IN_APP"],
    );
    setStatus(announcement.status);
    setAttachment(null);
    setRemoveAttachment(false);
    setOpen(true);
  };

  const openDetails = (announcement: Announcement) => {
    setSelectedAnnouncement(announcement);
    setDetailOpen(true);
  };

  const toggleChannel = (channel: string, checked: boolean) => {
    setChannels((prev) => {
      if (checked) return Array.from(new Set([...prev, channel]));
      const next = prev.filter((value) => value !== channel);
      return next.length > 0 ? next : ["IN_APP"];
    });
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      let response: Response;
      if (editingId) {
        const formData = new FormData();
        formData.append("id", editingId);
        formData.append("title", title.trim());
        formData.append("content", content);
        formData.append("channels", JSON.stringify(channels));
        formData.append("status", status);
        formData.append("removeAttachment", String(removeAttachment));
        if (attachment) formData.append("attachment", attachment);

        response = await fetch("/api/announcements", {
          method: "PATCH",
          body: formData,
        });
      } else {
        const formData = new FormData();
        formData.append("title", title.trim());
        formData.append("content", content);
        formData.append("channels", JSON.stringify(channels));
        formData.append("status", status);
        if (attachment) formData.append("attachment", attachment);

        response = await fetch("/api/announcements", {
          method: "POST",
          body: formData,
        });
      }

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: editingId
            ? t("announcements.toast.updateFailed")
            : t("announcements.toast.createFailed"),
          description:
            payload.message || t("announcements.toast.saveFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      const nextAnnouncement = {
        ...payload.announcement,
        delivery: payload.announcement?.delivery || payload.delivery || [],
      };

      setAnnouncements((prev) => {
        if (editingId) {
          return prev.map((item) =>
            item.id === editingId ? nextAnnouncement : item,
          );
        }
        return [nextAnnouncement, ...prev];
      });

      toast({
        title: editingId
          ? t("announcements.toast.updated")
          : t("announcements.toast.created"),
        description: editingId
          ? t("announcements.toast.updatedDescription")
          : t("announcements.toast.createdDescription"),
      });
      setOpen(false);
      resetForm();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/announcements?id=${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: t("announcements.toast.deleteFailed"),
          description:
            payload.message || t("announcements.toast.deleteFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      setAnnouncements((prev) =>
        prev.filter((item) => item.id !== deleteTarget.id),
      );
      toast({ title: t("announcements.toast.deleted") });
    } finally {
      setSubmitting(false);
      setDeleteTarget(null);
    }
  };

  const handleImport = async (file: File) => {
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/announcements/import", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload.message || t("announcements.toast.importFailedDescription"),
        );
      }

      toast({
        title: t("announcements.toast.importCompleted"),
        description: t("announcements.toast.importCompletedDescription", {
          imported: payload.imported,
          errors: payload.errors?.length || 0,
        }),
      });
      router.refresh();
    } catch (error) {
      toast({
        title: t("announcements.toast.importFailed"),
        description:
          error instanceof Error
            ? error.message
            : t("announcements.toast.importFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const getDeliveryVariant = (
    deliveryStatus: string,
  ): "default" | "secondary" | "outline" => {
    if (deliveryStatus === "sent" || deliveryStatus === "delivered")
      return "default";
    if (deliveryStatus === "partial") return "secondary";
    return "outline";
  };

  const handleSort = (
    field: "title" | "status" | "createdByName" | "createdAt",
  ) => {
    const nextOrder =
      sortField === field
        ? sortOrder === "asc"
          ? "desc"
          : "asc"
        : field === "createdAt"
          ? "desc"
          : "asc";
    router.push(buildUrl({ sort: field, order: nextOrder, page: "1" }));
  };

  const SortIcon = ({
    field,
  }: {
    field: "title" | "status" | "createdByName" | "createdAt";
  }) => {
    if (sortField !== field)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const toggleCol = (col: keyof typeof visibleCols) => {
    setVisibleCols((prev) => ({ ...prev, [col]: !prev[col] }));
  };

  const visibleColumnCount = Object.values(visibleCols).filter(Boolean).length;
  const colSpan = visibleColumnCount + 2;

  const handleBulkStatus = async (
    nextStatus: "PUBLISHED" | "ARCHIVED" | "DRAFT",
  ) => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/announcements/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, status: nextStatus }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: t("announcements.toast.bulkUpdateFailed"),
          description:
            payload.message ||
            t("announcements.toast.bulkUpdateFailedDescription"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("announcements.toast.bulkUpdated", {
          count: selectedIds.length,
        }),
      });
      setSelectedIds([]);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const response = await fetch("/api/announcements/bulk", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: t("announcements.toast.bulkDeleteFailed"),
          description:
            payload.message ||
            t("announcements.toast.bulkDeleteFailedDescription"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("announcements.toast.bulkDeleted", {
          count: selectedIds.length,
        }),
      });
      setSelectedIds([]);
      router.refresh();
    } finally {
      setSubmitting(false);
      setBulkDeleteOpen(false);
    }
  };

  return (
    <>
      <PageLayout
        header={{
          title: t("nav.announcements"),
          description: t("announcements.description"),
          actions: (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild size="sm" className="h-9">
                <a
                  href={`/api/export/announcements?${new URLSearchParams(
                    Object.entries({
                      search: searchParams.search || "",
                      status: searchParams.status || "",
                      channel: searchParams.channel || "",
                    }).filter(([, value]) => value !== ""),
                  ).toString()}`}
                  download
                >
                  <Download className="mr-2 h-4 w-4" />
                  {t("announcements.exportExcel")}
                </a>
              </Button>
              {canManage && (
                <SpreadsheetImportDialog
                  buttonClassName="h-9"
                  buttonLabel={t("announcements.importSpreadsheet")}
                  buttonSize="sm"
                  title={t("announcements.importTitle")}
                  description={t("announcements.importDescription")}
                  importLabel={t("announcements.importTitle")}
                  onImport={handleImport}
                  templateUrl="/import-templates/announcements.csv"
                />
              )}
              {canManage && (
                <Button onClick={openCreate} size="sm" className="h-9">
                  <Plus className="mr-2 h-4 w-4" />
                  {t("announcements.newAnnouncement")}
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
        {!tableReady && (
          <Alert variant="destructive">
            <Megaphone className="h-4 w-4" />
            <AlertTitle>{t("announcements.tableNotReady")}</AlertTitle>
            <AlertDescription>
              {t("announcements.tableNotReadyDescription")}
            </AlertDescription>
          </Alert>
        )}

        {canManage && deliveryConfig && !deliveryConfig.emailReady && (
          <Alert>
            <Megaphone className="h-4 w-4" />
            <AlertTitle>{t("announcements.deliveryAttention")}</AlertTitle>
            <AlertDescription>
              {deliveryConfig.emailMessage || t("announcements.emailNotReady")}
            </AlertDescription>
          </Alert>
        )}

        <DataTableFilters
          search={search}
          onSearchChange={setSearch}
          onSearch={(value) => {
            router.push(buildUrl({ search: value, page: "1" }));
          }}
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters(!showFilters)}
          searchPlaceholder={t("announcements.searchPlaceholder")}
          visibleColumns={visibleCols}
          onToggleColumn={(column) =>
            toggleCol(column as keyof typeof visibleCols)
          }
          columnLabels={{
            title: t("announcements.column.title"),
            status: t("common.status"),
            channels: t("announcements.column.channels"),
            delivery: t("announcements.column.delivery"),
            postedBy: t("announcements.column.postedBy"),
            updated: t("announcements.column.updated"),
          }}
          hasActiveFilters={Boolean(
            searchParams.status || searchParams.channel,
          )}
          onClearFilters={() =>
            router.push(buildUrl({ status: "", channel: "", page: "1" }))
          }
          filterContent={
            <>
              <FilterField label={t("common.status")}>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    router.push(
                      buildUrl({
                        status: value === "all" ? "" : value,
                        page: "1",
                      }),
                    );
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("announcements.filterByStatus")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("announcements.allStatuses")}
                    </SelectItem>
                    <SelectItem value="PUBLISHED">
                      {t("announcements.status.published")}
                    </SelectItem>
                    <SelectItem value="DRAFT">
                      {t("announcements.status.draft")}
                    </SelectItem>
                    <SelectItem value="ARCHIVED">
                      {t("announcements.status.archived")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label={t("announcements.column.channel")}>
                <Select
                  value={channelFilter}
                  onValueChange={(value) => {
                    router.push(
                      buildUrl({
                        channel: value === "all" ? "" : value,
                        page: "1",
                      }),
                    );
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("announcements.filterByChannel")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      {t("announcements.allChannels")}
                    </SelectItem>
                    <SelectItem value="IN_APP">
                      {t("announcements.channel.inApp")}
                    </SelectItem>
                    <SelectItem value="EMAIL">
                      {t("announcements.channel.email")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FilterField>
            </>
          }
        />

        {canManage && selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
            <div className="text-sm font-medium">
              {t("announcements.selectedCount", {
                count: selectedIds.length,
                plural: selectedIds.length !== 1 ? "s" : "",
              })}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleBulkStatus("PUBLISHED")}
                disabled={submitting}
              >
                <Send className="mr-2 h-4 w-4" />
                {t("announcements.bulkPublish")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleBulkStatus("ARCHIVED")}
                disabled={submitting}
              >
                <Archive className="mr-2 h-4 w-4" />
                {t("announcements.bulkArchive")}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={submitting}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                {t("announcements.bulkDelete")}
              </Button>
            </div>
          </div>
        )}

        <DataTableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={allVisibleSelected}
                    onCheckedChange={(checked) =>
                      toggleSelectAllVisible(checked === true)
                    }
                    aria-label={t("announcements.selectAllVisible")}
                  />
                </TableHead>
                {visibleCols.title && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("title")}
                  >
                    {t("announcements.column.title")} <SortIcon field="title" />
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
                {visibleCols.channels && (
                  <TableHead>{t("announcements.column.channels")}</TableHead>
                )}
                {visibleCols.delivery && (
                  <TableHead>{t("announcements.column.delivery")}</TableHead>
                )}
                {visibleCols.postedBy && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("createdByName")}
                  >
                    {t("announcements.column.postedBy")}{" "}
                    <SortIcon field="createdByName" />
                  </TableHead>
                )}
                {visibleCols.updated && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("createdAt")}
                  >
                    {t("announcements.column.updated")}{" "}
                    <SortIcon field="createdAt" />
                  </TableHead>
                )}
                <TableHead>{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {announcements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colSpan}>
                    <EmptyState
                      title={t("announcements.emptyTitle")}
                      description={t("announcements.emptyDescription")}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                announcements.map((announcement) => (
                  <TableRow key={announcement.id}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(announcement.id)}
                        onCheckedChange={(checked) =>
                          toggleSelected(announcement.id, checked === true)
                        }
                        aria-label={t("announcements.selectAnnouncement", {
                          title: announcement.title,
                        })}
                      />
                    </TableCell>
                    {visibleCols.title && (
                      <TableCell className="">
                        <div className="space-y-1">
                          <div className="font-medium">
                            {announcement.title}
                          </div>
                          <div
                            className="line-clamp-2 text-xs text-muted-foreground"
                            dangerouslySetInnerHTML={{
                              __html: announcement.content,
                            }}
                          />
                          {announcement.attachmentUrl && (
                            <Link
                              href={announcement.attachmentUrl}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              {announcement.attachmentName ||
                                t("announcements.attachment")}
                            </Link>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.status && (
                      <TableCell>
                        <Badge
                          variant={
                            announcement.status === "PUBLISHED"
                              ? "default"
                              : announcement.status === "ARCHIVED"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {translateAnnouncementStatus(announcement.status, t)}
                        </Badge>
                      </TableCell>
                    )}
                    {visibleCols.channels && (
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {announcement.channels.map((channel) => (
                            <Badge
                              key={`${announcement.id}-${channel}`}
                              variant="outline"
                            >
                              {translateAnnouncementChannel(channel, t)}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.delivery && (
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {announcement.delivery.length > 0 ? (
                            announcement.delivery.map((delivery) => (
                              <Badge
                                key={`${announcement.id}-${delivery.channel}-${delivery.status}`}
                                variant={getDeliveryVariant(delivery.status)}
                              >
                                {translateAnnouncementChannel(
                                  delivery.channel,
                                  t,
                                )}
                                : {translateDeliveryStatus(delivery.status, t)}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {t("announcements.noDeliveryLogs")}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.postedBy && (
                      <TableCell>{announcement.createdByName}</TableCell>
                    )}
                    {visibleCols.updated && (
                      <TableCell>
                        {formatDistanceToNow(new Date(announcement.createdAt), {
                          addSuffix: true,
                        })}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 action-icon-button"
                          onClick={() => openDetails(announcement)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canManage && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 action-icon-button"
                              onClick={() => openEdit(announcement)}
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 action-icon-button-delete"
                              onClick={() => setDeleteTarget(announcement)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={(value) =>
              router.push(buildUrl({ page: value.toString() }))
            }
            onPageSizeChange={(value) => {
              router.push(buildUrl({ pageSize: value.toString(), page: "1" }));
            }}
            availablePageSizes={PAGE_SIZE_OPTIONS}
            recordName={t("announcements.recordName")}
          />
        </DataTableCard>
      </PageLayout>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) resetForm();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingId
                ? t("announcements.editTitle")
                : t("announcements.createTitle")}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="announcement-title">
                {t("announcements.field.title")}
              </Label>
              <Input
                id="announcement-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("announcements.titlePlaceholder")}
                maxLength={160}
              />
            </div>

            <div className="space-y-2">
              <Label>{t("announcements.field.announcement")}</Label>
              <RichTextEditor
                value={content}
                onChange={setContent}
                placeholder={t("announcements.contentPlaceholder")}
                rows={8}
              />
            </div>

            <div className="space-y-2">
              <Label>{t("announcements.field.deliveryChannels")}</Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {CHANNEL_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const checked = channels.includes(option.key);

                  return (
                    <label
                      key={option.key}
                      className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer hover:bg-accent"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(value) =>
                          toggleChannel(option.key, value === true)
                        }
                      />
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <span>{t(option.labelKey)}</span>
                    </label>
                  );
                })}
              </div>
              {canManage && deliveryConfig && !deliveryConfig.emailReady && (
                <p className="text-xs text-amber-600">
                  {t("announcements.emailNotReady")}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("common.status")}</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("announcements.chooseStatus")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">
                      {t("announcements.status.draft")}
                    </SelectItem>
                    <SelectItem value="PUBLISHED">
                      {t("announcements.status.published")}
                    </SelectItem>
                    <SelectItem value="ARCHIVED">
                      {t("announcements.status.archived")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="announcement-attachment">
                  {t("announcements.field.memoFile")}
                </Label>
                <FileUploadField
                  id="announcement-attachment"
                  accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
                  onChange={(event) =>
                    setAttachment(event.target.files?.[0] ?? null)
                  }
                  onClear={() => setAttachment(null)}
                  selectedFiles={attachment ? [attachment] : []}
                  description={t("announcements.attachmentDescription")}
                />
                {editingId && (
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Checkbox
                      checked={removeAttachment}
                      onCheckedChange={(checked) =>
                        setRemoveAttachment(checked === true)
                      }
                    />
                    {t("announcements.removeCurrentAttachment")}
                  </label>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={
                !tableReady || submitting || !title.trim() || !content.trim()
              }
            >
              {submitting
                ? t("announcements.saving")
                : editingId
                  ? t("announcements.saveChanges")
                  : t("announcements.createTitle")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={detailOpen}
        onOpenChange={(nextOpen) => {
          setDetailOpen(nextOpen);
          if (!nextOpen) setSelectedAnnouncement(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {selectedAnnouncement?.title || t("announcements.detailTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("announcements.detailDescription")}
            </DialogDescription>
          </DialogHeader>

          {selectedAnnouncement && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge
                  variant={
                    selectedAnnouncement.status === "PUBLISHED"
                      ? "default"
                      : selectedAnnouncement.status === "ARCHIVED"
                        ? "secondary"
                        : "outline"
                  }
                >
                  {translateAnnouncementStatus(selectedAnnouncement.status, t)}
                </Badge>
                {selectedAnnouncement.channels.map((channel) => (
                  <Badge key={`detail-${channel}`} variant="outline">
                    {translateAnnouncementChannel(channel, t)}
                  </Badge>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {t("announcements.column.postedBy")}
                  </p>
                  <p className="text-sm">
                    {selectedAnnouncement.createdByName}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {t("announcements.column.updated")}
                  </p>
                  <p className="text-sm">
                    {formatDistanceToNow(
                      new Date(selectedAnnouncement.createdAt),
                      { addSuffix: true },
                    )}
                  </p>
                </div>
              </div>

              <div
                className="prose prose-sm max-w-none rounded-lg border bg-muted/30 p-4"
                dangerouslySetInnerHTML={{
                  __html: selectedAnnouncement.content,
                }}
              />

              <div className="flex flex-wrap gap-2">
                {selectedAnnouncement.delivery.length > 0 ? (
                  selectedAnnouncement.delivery.map((delivery) => (
                    <Badge
                      key={`detail-delivery-${delivery.channel}-${delivery.status}`}
                      variant={getDeliveryVariant(delivery.status)}
                    >
                      {translateAnnouncementChannel(delivery.channel, t)}:{" "}
                      {translateDeliveryStatus(delivery.status, t)}
                    </Badge>
                  ))
                ) : (
                  <Badge variant="outline">
                    {t("announcements.noDeliveryLogs")}
                  </Badge>
                )}
              </div>

              {selectedAnnouncement.attachmentUrl && (
                <Link
                  href={selectedAnnouncement.attachmentUrl}
                  target="_blank"
                  className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <FileText className="h-4 w-4" />
                  {selectedAnnouncement.attachmentName ||
                    t("announcements.openAttachment")}
                </Link>
              )}
            </div>
          )}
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
            <DialogTitle>{t("announcements.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("announcements.deleteDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={submitting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleDelete}
              disabled={submitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {submitting ? t("announcements.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("announcements.bulkDeleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("announcements.bulkDeleteDescription", {
                count: selectedIds.length,
                plural: selectedIds.length !== 1 ? "s" : "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkDeleteOpen(false)}
              disabled={submitting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleBulkDelete}
              disabled={submitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {submitting ? t("announcements.deleting") : t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
