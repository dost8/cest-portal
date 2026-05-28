"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { provinces, provinceLabels } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Send,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Eye,
  Trash2,
  RefreshCw,
  Loader2,
  FileSpreadsheet,
} from "lucide-react";
import { TableEmptyState } from "@/components/ui/empty-state";
import Link from "next/link";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { NOTIFICATION_COLORS } from "@/components/layout/ui-constants";
import { useTranslation } from "@/hooks/use-translation";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import type {
  NotificationLogListItem,
  NotificationLogStats,
} from "@/lib/notification-log-data";

type Notification = NotificationLogListItem;
type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

interface NotificationPaginationData {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface NotificationLogClientProps {
  initialNotifications: Notification[];
  initialPagination: NotificationPaginationData;
  initialStats: NotificationLogStats;
  initialFilters: Record<string, string | undefined>;
}

const buildNotificationLogFetchKey = ({
  page,
  pageSize,
  search,
  province,
  type,
  channel,
  status,
  from,
  to,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search: string;
  province: string;
  type: string;
  channel: string;
  status: string;
  from: string;
  to: string;
  sortField: string;
  sortOrder: "asc" | "desc";
}) =>
  JSON.stringify({
    page,
    pageSize,
    search,
    province,
    type,
    channel,
    status,
    from,
    to,
    sortField,
    sortOrder,
  });

function parseNotificationPreferences(raw: unknown) {
  try {
    const parsed =
      typeof raw === "string" ? JSON.parse(raw || "{}") : (raw ?? {});
    return {
      email: parsed?.email !== false,
      inApp: parsed?.inApp !== false,
    };
  } catch {
    return {
      email: true,
      inApp: true,
    };
  }
}

const translateWithFallback = (t: Translate, key: string, fallback: string) => {
  const translated = t(key);
  return translated === key ? fallback : translated;
};

const notificationTriggerLabel = (
  triggerType: string | null | undefined,
  t: Translate,
) => {
  if (!triggerType) return "—";
  if (triggerType === "MANUAL") return t("notif.log.type.manual");
  return translateWithFallback(
    t,
    `notif.rules.trigger.${triggerType}`,
    triggerType.replace(/_/g, " "),
  );
};

const notificationChannelLabel = (
  channel: string | null | undefined,
  t: Translate,
) => {
  if (channel === "EMAIL") return t("notif.analytics.channelEmail");
  if (channel === "IN_APP") return t("notif.analytics.channelInApp");
  return channel || "—";
};

const notificationStatusLabel = (
  status: string | null | undefined,
  t: Translate,
) => {
  if (!status) return t("notif.log.status.unknown");
  return translateWithFallback(t, `notif.log.status.${status}`, status);
};

export function NotificationLogClient({
  initialNotifications,
  initialPagination,
  initialStats,
  initialFilters,
}: NotificationLogClientProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const { can } = usePermissions();
  const [notifications, setNotifications] =
    useState<Notification[]>(initialNotifications);
  const [pagination, setPagination] =
    useState<NotificationPaginationData>(initialPagination);
  const [stats, setStats] = useState<NotificationLogStats>(initialStats);
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState(initialFilters.search || "");
  const deferredSearch = useDeferredValue(search);
  const [filterProvince, setFilterProvince] = useState(
    initialFilters.province || "",
  );
  const [filterType, setFilterType] = useState(initialFilters.type || "");
  const [filterChannel, setFilterChannel] = useState(
    initialFilters.channel || "",
  );
  const [filterStatus, setFilterStatus] = useState(initialFilters.status || "");
  const [filterFrom, setFilterFrom] = useState(initialFilters.from || "");
  const [filterTo, setFilterTo] = useState(initialFilters.to || "");
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.pageSize);
  const [sortField, setSortField] = useState(initialFilters.sort || "sentAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(
    initialFilters.order === "asc" ? "asc" : "desc",
  );
  const [listLoading, setListLoading] = useState(false);
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>(
    [],
  );
  const [visibleCols, setVisibleCols] = useState({
    dateTime: true,
    cestCode: true,
    title: true,
    triggerType: true,
    channel: true,
    recipient: true,
    status: true,
    actions: true,
  });
  const [realtimeUpdates, setRealtimeUpdates] = useState(true);
  const [mounted, setMounted] = useState(false);
  const initialFetchKeyRef = useRef(
    buildNotificationLogFetchKey({
      page: initialPagination.page,
      pageSize: initialPagination.pageSize,
      search: initialFilters.search || "",
      province: initialFilters.province || "",
      type: initialFilters.type || "",
      channel: initialFilters.channel || "",
      status: initialFilters.status || "",
      from: initialFilters.from || "",
      to: initialFilters.to || "",
      sortField: initialFilters.sort || "sentAt",
      sortOrder: initialFilters.order === "asc" ? "asc" : "desc",
    }),
  );
  const [notificationPrefs, setNotificationPrefs] = useState({
    email: true,
    inApp: true,
  });

  const colLabels: Record<string, string> = {
    dateTime: t("notif.dateTime"),
    cestCode: t("notif.cestCode"),
    title: t("notif.projectTitle"),
    triggerType: t("notif.type"),
    channel: t("notif.channel"),
    recipient: t("notif.recipient"),
    status: t("notif.status"),
    actions: t("notif.actions"),
  };

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("notif-live-updates");
    if (saved !== null) {
      setRealtimeUpdates(saved === "true");
    }
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const prefs = parseNotificationPreferences(data.notifications);
        setNotificationPrefs(prefs);
        if (!prefs.inApp) {
          setRealtimeUpdates(false);
          localStorage.setItem("notif-live-updates", "false");
        }
        if (!prefs.email) {
          setManualChannel("EMAIL");
        }
      })
      .catch(() => {});
  }, []);

  const toggleRealtimeUpdates = () => {
    if (!notificationPrefs.inApp) {
      toast({
        title: t("notif.log.toast.inAppDisabled"),
        description: t("notif.log.toast.inAppDisabledDesc"),
        variant: "destructive",
      });
      return;
    }
    setRealtimeUpdates((prev) => {
      const next = !prev;
      localStorage.setItem("notif-live-updates", String(next));
      return next;
    });
  };
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>(
    [],
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [manualProjectId, setManualProjectId] = useState("");
  const [manualChannel, setManualChannel] = useState("EMAIL");
  const [manualRecipient, setManualRecipient] = useState("");
  const [manualMessage, setManualMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(new Set());
  const [bulkRetrying, setBulkRetrying] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const fetchNotifications = useCallback(
    async (requestedPage = currentPage) => {
      setListLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(requestedPage),
          pageSize: String(pageSize),
          sort: sortField,
          order: sortOrder,
        });

        if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
        if (filterProvince) params.set("province", filterProvince);
        if (filterType) params.set("type", filterType);
        if (filterChannel) params.set("channel", filterChannel);
        if (filterStatus) params.set("status", filterStatus);
        if (filterFrom) params.set("from", filterFrom);
        if (filterTo) params.set("to", filterTo);

        const res = await fetch(`/api/notifications?${params.toString()}`);
        if (!res.ok) {
          throw new Error(t("notif.log.toast.loadFailed"));
        }

        const data = await res.json();

        if (requestedPage > data.totalPages) {
          setCurrentPage(data.totalPages);
          return;
        }

        setNotifications(data.notifications);
        setPagination({
          total: data.total,
          page: data.page,
          pageSize: data.pageSize,
          totalPages: data.totalPages,
        });
        setStats(data.stats);
      } catch {
        toast({
          title: t("notif.log.toast.loadFailed"),
          variant: "destructive",
        });
      } finally {
        setListLoading(false);
      }
    },
    [
      currentPage,
      deferredSearch,
      filterChannel,
      filterFrom,
      filterProvince,
      filterStatus,
      filterTo,
      filterType,
      pageSize,
      sortField,
      sortOrder,
      toast,
      t,
    ],
  );

  useEffect(() => {
    const fetchKey = buildNotificationLogFetchKey({
      page: currentPage,
      pageSize,
      search: deferredSearch.trim(),
      province: filterProvince,
      type: filterType,
      channel: filterChannel,
      status: filterStatus,
      from: filterFrom,
      to: filterTo,
      sortField,
      sortOrder,
    });

    if (fetchKey === initialFetchKeyRef.current) {
      return;
    }

    void fetchNotifications();
  }, [
    currentPage,
    deferredSearch,
    fetchNotifications,
    filterChannel,
    filterFrom,
    filterProvince,
    filterStatus,
    filterTo,
    filterType,
    pageSize,
    sortField,
    sortOrder,
  ]);

  const handleManualSend = async () => {
    if (!manualProjectId || !manualRecipient) return;
    if (manualChannel === "EMAIL" && !notificationPrefs.email) {
      toast({
        title: t("notif.log.toast.emailDisabled"),
        variant: "destructive",
      });
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/notifications/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: manualProjectId,
          channel: manualChannel,
          recipient: manualRecipient,
          message: manualMessage || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.log.toast.sendFailed"),
          description:
            err.error || err.message || t("notif.log.toast.sendFailedDesc"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("notif.log.toast.sent"),
        description: t("notif.log.toast.sentDesc", {
          recipient: manualRecipient,
          channel: notificationChannelLabel(manualChannel, t),
        }),
      });
      setManualOpen(false);
      setManualProjectId("");
      setManualRecipient("");
      setManualMessage("");
      await fetchNotifications();
    } catch {
      toast({ title: t("notif.log.toast.sendFailed"), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const handleRetry = async (id: string) => {
    setRetryingIds((prev) => new Set(prev).add(id));
    try {
      const res = await fetch(`/api/notifications/${id}/retry`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.log.toast.retryFailed"),
          description:
            err.error || err.message || t("notif.log.toast.retryFailedDesc"),
          variant: "destructive",
        });
        return;
      }
      toast({ title: t("notif.log.toast.retried") });
      await fetchNotifications();
    } catch {
      toast({
        title: t("notif.log.toast.retryFailed"),
        variant: "destructive",
      });
    } finally {
      setRetryingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleBulkRetry = async () => {
    if (selectedNotifications.length === 0) return;
    setBulkRetrying(true);
    try {
      const res = await fetch("/api/notifications/bulk-retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedNotifications }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.log.toast.bulkRetryFailed"),
          description:
            err.error ||
            err.message ||
            t("notif.log.toast.bulkRetryFailedDesc"),
          variant: "destructive",
        });
        return;
      }
      const result = await res.json().catch(() => ({}));
      toast({
        title: t("notif.log.toast.bulkRetried", {
          count: result.retried ?? selectedNotifications.length,
        }),
        description: result.skipped
          ? t("notif.log.toast.bulkRetrySkipped", { count: result.skipped })
          : undefined,
      });
      setSelectedNotifications([]);
      await fetchNotifications();
    } catch {
      toast({
        title: t("notif.log.toast.bulkRetryFailed"),
        variant: "destructive",
      });
    } finally {
      setBulkRetrying(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedNotifications.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await fetch("/api/notifications/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedNotifications }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.log.toast.bulkDeleteFailed"),
          description:
            err.error ||
            err.message ||
            t("notif.log.toast.bulkDeleteFailedDesc"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t("notif.log.toast.bulkDeleted", {
          count: selectedNotifications.length,
        }),
      });
      setSelectedNotifications([]);
      await fetchNotifications();
    } catch {
      toast({
        title: t("notif.log.toast.bulkDeleteFailed"),
        variant: "destructive",
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const toggleSelection = (id: string) => {
    setSelectedNotifications((prev) =>
      prev.includes(id) ? prev.filter((n) => n !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (
      displayNotifications.length > 0 &&
      displayNotifications.every((notification) =>
        selectedNotifications.includes(notification.id),
      )
    ) {
      setSelectedNotifications([]);
    } else {
      setSelectedNotifications(
        displayNotifications.map((notification) => notification.id),
      );
    }
  };

  // Real-time updates with Server-Sent Events
  useEffect(() => {
    if (!realtimeUpdates || !notificationPrefs.inApp) return;

    const eventSource = new EventSource("/api/notifications/live");

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);

        // Ignore handshake / heartbeat messages — only process real notification arrays
        if (payload?.type !== "notifications" || !Array.isArray(payload.data))
          return;

        const incoming: Notification[] = payload.data.filter(
          (n: Notification) => n?.id && n?.projectId,
        );
        if (incoming.length === 0) return;

        setLiveNotifications((prev: Notification[]) =>
          [
            ...incoming.filter((n) => !prev.some((p) => p.id === n.id)),
            ...prev,
          ].slice(0, 10),
        );
        toast({
          title: t("notif.newNotification"),
          description: t("notif.log.toast.newReceived", {
            count: incoming.length,
          }),
        });
      } catch {
        // Ignore malformed SSE frames
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      setRealtimeUpdates(false);
      toast({
        title: t("notif.log.toast.realtimeDisabled"),
        description: t("notif.log.toast.connectionLost"),
        variant: "destructive",
      });
    };

    return () => eventSource.close();
  }, [realtimeUpdates, notificationPrefs.inApp, toast, t]);

  const SortIcon = ({ field }: { field: string }) => {
    const isActive = sortField === field;
    const isAsc = isActive && sortOrder === "asc";
    if (!isActive)
      return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />;
    return isAsc ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
    setCurrentPage(1);
  };

  const toggleColumn = (column: string) => {
    setVisibleCols((prev) => ({
      ...prev,
      [column]: !prev[column as keyof typeof prev],
    }));
  };

  const hasActiveQueryFilters = Boolean(
    deferredSearch.trim() ||
      filterProvince ||
      filterType ||
      filterChannel ||
      filterStatus ||
      filterFrom ||
      filterTo,
  );

  // Merge live notifications (deduped) with server-provided notifications
  const displayNotifications =
    realtimeUpdates &&
    liveNotifications.length > 0 &&
    !hasActiveQueryFilters &&
    sortField === "sentAt" &&
    sortOrder === "desc"
      ? [
          ...liveNotifications.filter(
            (ln) => !notifications.some((n) => n.id === ln.id),
          ),
          ...notifications,
        ]
      : notifications;

  const statusBadge = (status: string | undefined | null) => {
    if (!status)
      return <Badge variant="outline">{t("notif.log.status.unknown")}</Badge>;
    const colors = NOTIFICATION_COLORS.status;
    const color = colors[status as keyof typeof colors] || colors.default;
    return (
      <Badge
        variant={
          status === "sent" || status === "delivered"
            ? "default"
            : status === "failed" || status === "bounced"
              ? "destructive"
              : "outline"
        }
        className={color}
        aria-label={t("notif.log.statusAria", {
          status: notificationStatusLabel(status, t),
        })}
      >
        {notificationStatusLabel(status, t)}
      </Badge>
    );
  };

  const kpiCards = [
    {
      title: t("notif.total"),
      value: stats.totalCount,
      icon: Bell,
      color: NOTIFICATION_COLORS.kpi.total.icon,
      bg: NOTIFICATION_COLORS.kpi.total.bg,
    },
    {
      title: t("notif.sentDelivered"),
      value: stats.sentDeliveredCount,
      icon: CheckCircle2,
      color: NOTIFICATION_COLORS.kpi.sent.icon,
      bg: NOTIFICATION_COLORS.kpi.sent.bg,
    },
    {
      title: t("notif.failedBounced"),
      value: stats.failedBouncedCount,
      icon: AlertTriangle,
      color: NOTIFICATION_COLORS.kpi.failed.icon,
      bg: NOTIFICATION_COLORS.kpi.failed.bg,
    },
    {
      title: t("notif.emailNotifs"),
      value: stats.emailCount,
      icon: Mail,
      color: NOTIFICATION_COLORS.kpi.email.icon,
      bg: NOTIFICATION_COLORS.kpi.email.bg,
    },
  ];

  const filterContent = (
    <>
      <FilterField label={t("notif.log.filters.province")}>
        <Select
          value={filterProvince || "all"}
          onValueChange={(v) => {
            setFilterProvince(v === "all" ? "" : v);
            setCurrentPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue
              placeholder={t("notif.log.filters.provincePlaceholder")}
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("notif.log.filters.allProvinces")}
            </SelectItem>
            {provinces.map((p) => (
              <SelectItem key={p} value={p}>
                {provinceLabels[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("notif.type")}>
        <Select
          value={filterType || "all"}
          onValueChange={(v) => {
            setFilterType(v === "all" ? "" : v);
            setCurrentPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("notif.log.filters.typePlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("notif.log.filters.allTypes")}
            </SelectItem>
            <SelectItem value="MANUAL">
              {notificationTriggerLabel("MANUAL", t)}
            </SelectItem>
            <SelectItem value="SEMESTRAL_DEADLINE">
              {notificationTriggerLabel("SEMESTRAL_DEADLINE", t)}
            </SelectItem>
            <SelectItem value="SEMESTRAL_OVERDUE">
              {notificationTriggerLabel("SEMESTRAL_OVERDUE", t)}
            </SelectItem>
            <SelectItem value="SEMESTRAL_REPORTING_DEADLINE">
              {notificationTriggerLabel("SEMESTRAL_REPORTING_DEADLINE", t)}
            </SelectItem>
            <SelectItem value="SEMESTRAL_REPORTING_OVERDUE">
              {notificationTriggerLabel("SEMESTRAL_REPORTING_OVERDUE", t)}
            </SelectItem>
            <SelectItem value="LIQUIDATION_DEADLINE">
              {notificationTriggerLabel("LIQUIDATION_DEADLINE", t)}
            </SelectItem>
            <SelectItem value="LIQUIDATION_OVERDUE">
              {notificationTriggerLabel("LIQUIDATION_OVERDUE", t)}
            </SelectItem>
            <SelectItem value="FUND_RELEASE">
              {notificationTriggerLabel("FUND_RELEASE", t)}
            </SelectItem>
            <SelectItem value="TIMELINE_EXPIRY">
              {notificationTriggerLabel("TIMELINE_EXPIRY", t)}
            </SelectItem>
            <SelectItem value="TIMELINE_EXPIRED">
              {notificationTriggerLabel("TIMELINE_EXPIRED", t)}
            </SelectItem>
            <SelectItem value="EXTENSION_REMINDER">
              {notificationTriggerLabel("EXTENSION_REMINDER", t)}
            </SelectItem>
            <SelectItem value="EXTENSION_SUBMISSION_DUE">
              {notificationTriggerLabel("EXTENSION_SUBMISSION_DUE", t)}
            </SelectItem>
            <SelectItem value="EXTENSION_PROCESSING_WINDOW">
              {notificationTriggerLabel("EXTENSION_PROCESSING_WINDOW", t)}
            </SelectItem>
            <SelectItem value="FUNDING_RENEWAL_REMINDER">
              {notificationTriggerLabel("FUNDING_RENEWAL_REMINDER", t)}
            </SelectItem>
            <SelectItem value="CONTINUED_FUNDING_SUBMISSION_DUE">
              {notificationTriggerLabel("CONTINUED_FUNDING_SUBMISSION_DUE", t)}
            </SelectItem>
            <SelectItem value="QUARTERLY_REPORT_DEADLINE">
              {notificationTriggerLabel("QUARTERLY_REPORT_DEADLINE", t)}
            </SelectItem>
            <SelectItem value="QUARTERLY_REPORT_URGENT">
              {notificationTriggerLabel("QUARTERLY_REPORT_URGENT", t)}
            </SelectItem>
            <SelectItem value="DONATION_DUE">
              {notificationTriggerLabel("DONATION_DUE", t)}
            </SelectItem>
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("notif.channel")}>
        <Select
          value={filterChannel || "all"}
          onValueChange={(v) => {
            setFilterChannel(v === "all" ? "" : v);
            setCurrentPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("notif.analytics.filterByChannel")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("notif.analytics.allChannels")}
            </SelectItem>
            <SelectItem value="EMAIL">
              {notificationChannelLabel("EMAIL", t)}
            </SelectItem>
            <SelectItem value="IN_APP">
              {notificationChannelLabel("IN_APP", t)}
            </SelectItem>
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("notif.status")}>
        <Select
          value={filterStatus || "all"}
          onValueChange={(v) => {
            setFilterStatus(v === "all" ? "" : v);
            setCurrentPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("logbook.filters.statusPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              {t("logbook.filters.allStatuses")}
            </SelectItem>
            <SelectItem value="sent">
              {notificationStatusLabel("sent", t)}
            </SelectItem>
            <SelectItem value="delivered">
              {notificationStatusLabel("delivered", t)}
            </SelectItem>
            <SelectItem value="partial">
              {notificationStatusLabel("partial", t)}
            </SelectItem>
            <SelectItem value="failed">
              {notificationStatusLabel("failed", t)}
            </SelectItem>
            <SelectItem value="bounced">
              {notificationStatusLabel("bounced", t)}
            </SelectItem>
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label={t("notif.log.filters.from")}>
        <Input
          type="date"
          value={filterFrom}
          onChange={(e: any) => {
            setFilterFrom(e.target.value);
            setCurrentPage(1);
          }}
        />
      </FilterField>
      <FilterField label={t("notif.log.filters.to")}>
        <Input
          type="date"
          value={filterTo}
          onChange={(e: any) => {
            setFilterTo(e.target.value);
            setCurrentPage(1);
          }}
        />
      </FilterField>
    </>
  );

  const manualSendAction = can(Permissions.PROJECT_NOTIFICATIONS_MANAGE) && (
    <Dialog open={manualOpen} onOpenChange={setManualOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-9">
          <Send className="mr-2 h-4 w-4" />
          {t("notif.manualSend")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("notif.sendManual")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>{t("notif.projectIdLabel")}</Label>
            <Input
              placeholder={t("notif.log.manual.projectPlaceholder")}
              value={manualProjectId}
              onChange={(e: any) => setManualProjectId(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("notif.channelLabel")}</Label>
            <Select value={manualChannel} onValueChange={setManualChannel}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EMAIL" disabled={!notificationPrefs.email}>
                  {notificationChannelLabel("EMAIL", t)}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("notif.recipientLabel")}</Label>
            <Input
              placeholder={t("notif.log.manual.recipientPlaceholder")}
              value={manualRecipient}
              onChange={(e: any) => setManualRecipient(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("notif.messageLabel")}</Label>
            <Input
              placeholder={t("notif.log.manual.messagePlaceholder")}
              value={manualMessage}
              onChange={(e: any) => setManualMessage(e.target.value)}
            />
          </div>
          <Button
            onClick={handleManualSend}
            disabled={sending || !manualProjectId || !manualRecipient}
            className="w-full"
          >
            {sending ? t("notif.sending") : t("notif.sendBtn")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();

    if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
    if (filterProvince) params.set("province", filterProvince);
    if (filterType) params.set("type", filterType);
    if (filterChannel) params.set("channel", filterChannel);
    if (filterStatus) params.set("status", filterStatus);
    if (filterFrom) params.set("from", filterFrom);
    if (filterTo) params.set("to", filterTo);
    if (sortField) params.set("sortField", sortField);
    params.set("sortOrder", sortOrder);

    return `/api/export/notifications?${params.toString()}`;
  }, [
    deferredSearch,
    filterChannel,
    filterFrom,
    filterProvince,
    filterStatus,
    filterTo,
    filterType,
    sortField,
    sortOrder,
  ]);

  return (
    <PageLayout
      header={{
        title: t("nav.notifications"),
        description: t("notif.log.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" asChild>
              <a href={exportUrl} download>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                {t("notif.log.exportExcel")}
              </a>
            </Button>
            {manualSendAction}
            <Button
              variant="outline"
              size="sm"
              className={`h-9 ${realtimeUpdates ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800" : ""}`}
              onClick={toggleRealtimeUpdates}
              disabled={!mounted || !notificationPrefs.inApp}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${realtimeUpdates ? "animate-spin" : ""}`}
              />
              {!mounted
                ? t("notif.log.loading")
                : realtimeUpdates
                  ? t("notif.liveUpdatesOn")
                  : t("notif.liveUpdatesOff")}
            </Button>
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      <DataTableFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setCurrentPage(1);
        }}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        filterContent={filterContent}
        filterGridClassName="grid-cols-1 sm:grid-cols-3 lg:grid-cols-6"
        visibleColumns={visibleCols}
        onToggleColumn={toggleColumn}
        columnLabels={colLabels}
        searchPlaceholder={t("notif.log.searchPlaceholder")}
        hasActiveFilters={hasActiveQueryFilters}
        onClearFilters={() => {
          setSearch("");
          setFilterProvince("");
          setFilterType("");
          setFilterChannel("");
          setFilterStatus("");
          setFilterFrom("");
          setFilterTo("");
          setCurrentPage(1);
        }}
      >
        {selectedNotifications.length > 0 && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkRetry}
              disabled={bulkRetrying}
            >
              {bulkRetrying ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              {t("notif.retrySelected")}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
            >
              {bulkDeleting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              {t("notif.deleteSelected")}
            </Button>
          </>
        )}
      </DataTableFilters>

      <DataTableCard>
        <div
          className={`w-full overflow-x-auto transition-opacity ${listLoading ? "opacity-60" : ""}`}
        >
          <Table className=" [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_th]:text-xs [&_td]:text-xs sm:[&_th]:px-3 sm:[&_td]:px-3 sm:[&_td]:py-2 sm:[&_th]:text-xs sm:[&_td]:text-xs lg:[&_th]:px-4 lg:[&_td]:px-4 lg:[&_td]:py-3 lg:[&_th]:text-sm lg:[&_td]:text-sm">
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={
                      displayNotifications.length > 0 &&
                      displayNotifications.every((notification) =>
                        selectedNotifications.includes(notification.id),
                      )
                    }
                    onCheckedChange={toggleSelectAll}
                    aria-label={t("notif.log.selectAll")}
                  />
                </TableHead>
                {visibleCols.dateTime && (
                  <TableHead
                    key="dateTime"
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("sentAt")}
                    role="columnheader"
                    aria-sort={
                      sortField === "sentAt"
                        ? sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {t("notif.dateTime")} <SortIcon field="sentAt" />
                  </TableHead>
                )}
                {visibleCols.cestCode && (
                  <TableHead
                    key="cestCode"
                    className="cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("cestCode")}
                    role="columnheader"
                    aria-sort={
                      sortField === "cestCode"
                        ? sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {t("notif.cestCode")} <SortIcon field="cestCode" />
                  </TableHead>
                )}
                {visibleCols.title && (
                  <TableHead key="title">{t("notif.projectTitle")}</TableHead>
                )}
                {visibleCols.triggerType && (
                  <TableHead
                    key="triggerType"
                    className="cursor-pointer"
                    onClick={() => handleSort("triggerType")}
                    role="columnheader"
                    aria-sort={
                      sortField === "triggerType"
                        ? sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {t("notif.type")} <SortIcon field="triggerType" />
                  </TableHead>
                )}
                {visibleCols.channel && (
                  <TableHead
                    key="channel"
                    className="cursor-pointer"
                    onClick={() => handleSort("channel")}
                    role="columnheader"
                    aria-sort={
                      sortField === "channel"
                        ? sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {t("notif.channel")} <SortIcon field="channel" />
                  </TableHead>
                )}
                {visibleCols.recipient && (
                  <TableHead key="recipient">{t("notif.recipient")}</TableHead>
                )}
                {visibleCols.status && (
                  <TableHead
                    key="status"
                    className="cursor-pointer"
                    onClick={() => handleSort("status")}
                    role="columnheader"
                    aria-sort={
                      sortField === "status"
                        ? sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {t("notif.status")} <SortIcon field="status" />
                  </TableHead>
                )}
                {visibleCols.actions && (
                  <TableHead key="actions">{t("notif.actions")}</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayNotifications.length === 0 && (
                <TableEmptyState
                  colSpan={
                    Object.keys(visibleCols).filter(
                      (key) => visibleCols[key as keyof typeof visibleCols],
                    ).length + 1
                  }
                />
              )}
              {displayNotifications.map((n) => (
                <TableRow
                  key={n.id}
                  className={
                    liveNotifications.some((ln) => ln.id === n.id)
                      ? "bg-green-50 dark:bg-green-900/20"
                      : ""
                  }
                >
                  <TableCell>
                    <Checkbox
                      checked={selectedNotifications.includes(n.id)}
                      onCheckedChange={() => toggleSelection(n.id)}
                      aria-label={t("notif.log.selectNotification", {
                        code: n.project?.cestCode ?? t("notif.log.unknown"),
                      })}
                    />
                  </TableCell>
                  {visibleCols.dateTime && (
                    <TableCell className="whitespace-nowrap text-sm">
                      {n.sentAt && !isNaN(new Date(n.sentAt).getTime())
                        ? format(new Date(n.sentAt), "MMM d, yyyy HH:mm")
                        : "—"}
                      {liveNotifications.some((ln) => ln.id === n.id) && (
                        <Badge variant="outline" className="ml-2 text-xs">
                          {t("notif.log.newBadge")}
                        </Badge>
                      )}
                    </TableCell>
                  )}
                  {visibleCols.cestCode && (
                    <TableCell className="font-medium">
                      {n.project?.cestCode}
                    </TableCell>
                  )}
                  {visibleCols.title && (
                    <TableCell className="max-w-[200px] truncate">
                      {n.project?.title?.replace(/<[^>]*>/g, "")}
                    </TableCell>
                  )}
                  {visibleCols.triggerType && (
                    <TableCell className="text-sm">
                      {notificationTriggerLabel(n.triggerType, t)}
                    </TableCell>
                  )}
                  {visibleCols.channel && (
                    <TableCell>
                      <Badge
                        variant="outline"
                        aria-label={t("notif.log.channelAria", {
                          channel: notificationChannelLabel(n.channel, t),
                        })}
                      >
                        {notificationChannelLabel(n.channel, t)}
                      </Badge>
                    </TableCell>
                  )}
                  {visibleCols.recipient && (
                    <TableCell className="max-w-[180px] truncate text-sm">
                      {n.recipient}
                    </TableCell>
                  )}
                  {visibleCols.status && (
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {statusBadge(n.status)}
                        {n.errorMsg &&
                          (n.status === "failed" || n.status === "bounced") && (
                            <span className="text-xs text-destructive max-w-[180px] truncate block">
                              {n.errorMsg}
                            </span>
                          )}
                      </div>
                    </TableCell>
                  )}
                  {visibleCols.actions && (
                    <TableCell>
                      <div className="flex gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 sm:h-7 sm:w-7 action-icon-button"
                          asChild
                        >
                          <Link
                            href={`/projects/${n.projectId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <span className="sr-only">
                              {t("notif.log.viewProject")}
                            </span>
                            <Eye className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                          </Link>
                        </Button>
                        {can(Permissions.PROJECT_NOTIFICATIONS_MANAGE) &&
                          (n.status === "failed" || n.status === "bounced") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 sm:h-7 sm:w-7"
                              onClick={() => handleRetry(n.id)}
                              disabled={retryingIds.has(n.id)}
                              aria-label={t("notif.log.retryNotification")}
                            >
                              {retryingIds.has(n.id) ? (
                                <Loader2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                              )}
                            </Button>
                          )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination
          currentPage={currentPage}
          totalPages={pagination.totalPages}
          onPageChange={setCurrentPage}
          totalCount={pagination.total}
          pageSize={pageSize}
          onPageSizeChange={(newPageSize) => {
            setPageSize(newPageSize);
            setCurrentPage(1);
          }}
          recordName={t("notif.log.recordName")}
        />
      </DataTableCard>
    </PageLayout>
  );
}
