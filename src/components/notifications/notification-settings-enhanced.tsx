"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Bell,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Wifi,
  WifiOff,
  ChevronDown,
  FileSpreadsheet,
  Plus,
  Edit2,
  Trash2,
  Play,
  CheckSquare,
  Square,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableEmptyState } from "@/components/ui/empty-state";
import { PageLayout } from "@/components/layout/page-layout";
import {
  DataTableFilters,
  DataTableCard,
  FilterField,
  Pagination,
} from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { SpreadsheetImportDialog } from "@/components/import/spreadsheet-import-dialog";
import type {
  NotificationRuleListItem,
  NotificationRuleStats,
} from "@/lib/notification-rule-data";
import {
  notificationTriggerLabels as triggerLabels,
  supportedNotificationTriggerTypes as supportedTriggerOptions,
} from "@/lib/notification-rule-config";
import { useTranslation } from "@/hooks/use-translation";

type NotificationRule = NotificationRuleListItem;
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

interface NotificationSettingsClientProps {
  initialRules: NotificationRule[];
  initialPagination: NotificationPaginationData;
  initialStats: NotificationRuleStats;
}

const buildNotificationRulesFetchKey = ({
  page,
  pageSize,
  search,
  category,
  enabled,
  sortField,
  sortOrder,
}: {
  page: number;
  pageSize: number;
  search: string;
  category: string;
  enabled: string;
  sortField: string;
  sortOrder: "asc" | "desc";
}) =>
  JSON.stringify({
    page,
    pageSize,
    search,
    category,
    enabled,
    sortField,
    sortOrder,
  });

interface EscalationFormValue {
  level: number;
  delayHours: string;
  escalateTo: string;
  escalateEmail: string;
  escalateMobile: string;
  emailEnabled: boolean;
  conditionsInput: string;
}

type RuleFormSection = "what" | "when" | "how" | "advanced";

const categoryColors: Record<string, string> = {
  deadlines: "bg-blue-100 text-blue-800",
  overdue: "bg-red-100 text-red-800",
  confirmations: "bg-green-100 text-green-800",
  general: "bg-gray-100 text-gray-800",
};

const emptyEscalation = (level = 1): EscalationFormValue => ({
  level,
  delayHours: "24",
  escalateTo: "",
  escalateEmail: "",
  escalateMobile: "",
  emailEnabled: true,
  conditionsInput: "{}",
});

const translateWithFallback = (t: Translate, key: string, fallback: string) => {
  const translated = t(key);
  return translated === key ? fallback : translated;
};

const categoryLabel = (category: string, t: Translate) =>
  translateWithFallback(t, `notif.rules.category.${category}`, category);

const priorityLabel = (priority: string, t: Translate) =>
  translateWithFallback(t, `notif.rules.priority.${priority}`, priority);

const triggerLabel = (triggerType: string, t: Translate) =>
  translateWithFallback(
    t,
    `notif.rules.trigger.${triggerType}`,
    triggerLabels[triggerType] || triggerType,
  );

const ruleChannelLabel = (channel: "email" | "inApp", t: Translate) =>
  channel === "email" ? t("notif.rules.email") : t("notif.rules.insidePortal");

const daysLabel = (count: number, t: Translate) =>
  count === 1
    ? t("notif.rules.day", { count })
    : t("notif.rules.days", { count });

export function NotificationSettingsClient({
  initialRules,
  initialPagination,
  initialStats,
}: NotificationSettingsClientProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [rules, setRules] = useState<NotificationRule[]>(initialRules);
  const [pagination, setPagination] =
    useState<NotificationPaginationData>(initialPagination);
  const [stats, setStats] = useState<NotificationRuleStats>(initialStats);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterEnabled, setFilterEnabled] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialPagination.page);
  const [pageSize, setPageSize] = useState(initialPagination.pageSize);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const initialFetchKeyRef = useRef(
    buildNotificationRulesFetchKey({
      page: initialPagination.page,
      pageSize: initialPagination.pageSize,
      search: "",
      category: "all",
      enabled: "all",
      sortField: "name",
      sortOrder: "asc",
    }),
  );

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form states
  const [editingRule, setEditingRule] = useState<NotificationRule | null>(null);
  const [openRuleSection, setOpenRuleSection] =
    useState<RuleFormSection | null>("what");

  // SMTP status
  const [smtpStatus, setSmtpStatus] = useState<any>(null);
  const [loadingSmtp, setLoadingSmtp] = useState(true);

  // Rule form (shared for create and edit dialogs)
  const [newRuleForm, setNewRuleForm] = useState({
    name: "",
    description: "",
    triggerType: "SEMESTRAL_DEADLINE",
    category: "deadlines",
    priority: "medium",
    leadDaysInput: "30,15,7",
    customLeadDaysInput: "",
    emailEnabled: true,
    inAppEnabled: true,
    weekdaysOnly: true,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    timezone: "Asia/Manila",
    minIntervalHours: "24",
    maxDailyNotifications: "3",
    escalateTo: "",
    escalateEmail: "",
    escalateMobile: "",
    escalationLevel: "1",
    maxEscalationLevels: "3",
    conditionsInput: "{}",
    isTemplate: false,
    emailTemplateId: "",
    escalations: [] as EscalationFormValue[],
  });
  const [testRuleEmail, setTestRuleEmail] = useState("");
  const [testingRule, setTestingRule] = useState(false);

  // Column visibility
  const [visibleCols, setVisibleCols] = useState({
    name: true,
    triggerType: true,
    category: true,
    priority: true,
    leadDays: true,
    channels: true,
    schedule: true,
    enabled: true,
    actions: true,
  });

  // Sort state
  const [sortField, setSortField] = useState<string>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  const exportRulesUrl = useMemo(() => {
    const params = new URLSearchParams({
      sort: sortField,
      order: sortOrder,
    });

    if (deferredSearch.trim()) {
      params.set("search", deferredSearch.trim());
    }
    if (filterCategory !== "all") {
      params.set("category", filterCategory);
    }
    if (filterEnabled !== "all") {
      params.set("enabled", filterEnabled);
    }

    return `/api/notifications/rules/export?${params.toString()}`;
  }, [deferredSearch, filterCategory, filterEnabled, sortField, sortOrder]);

  useEffect(() => {
    fetchSmtpStatus();
  }, []);

  const fetchSmtpStatus = async () => {
    try {
      const res = await fetch("/api/email/test");
      const data = await res.json();
      setSmtpStatus(data);
    } catch {
      setSmtpStatus(null);
    } finally {
      setLoadingSmtp(false);
    }
  };

  const fetchRules = useCallback(
    async (requestedPage = currentPage) => {
      setListLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(requestedPage),
          pageSize: String(pageSize),
          sort: sortField,
          order: sortOrder,
        });

        if (deferredSearch.trim()) {
          params.set("search", deferredSearch.trim());
        }
        if (filterCategory !== "all") {
          params.set("category", filterCategory);
        }
        if (filterEnabled !== "all") {
          params.set("enabled", filterEnabled);
        }

        const res = await fetch(
          `/api/notifications/rules?${params.toString()}`,
        );
        if (!res.ok) {
          throw new Error(t("notif.rules.toast.loadFailed"));
        }

        const data = await res.json();

        if (requestedPage > data.totalPages) {
          setCurrentPage(data.totalPages);
          return;
        }

        setRules(data.rules);
        setPagination({
          total: data.total,
          page: data.page,
          pageSize: data.pageSize,
          totalPages: data.totalPages,
        });
        setStats(data.stats);
        setSelectedRules((prev) => {
          const nextSelection = new Set<string>();

          for (const id of prev) {
            if (data.rules.some((rule: NotificationRule) => rule.id === id)) {
              nextSelection.add(id);
            }
          }

          return nextSelection;
        });
      } catch {
        toast({
          title: t("notif.rules.toast.loadFailed"),
          variant: "destructive",
        });
      } finally {
        setListLoading(false);
      }
    },
    [
      currentPage,
      deferredSearch,
      filterCategory,
      filterEnabled,
      pageSize,
      sortField,
      sortOrder,
      toast,
      t,
    ],
  );

  useEffect(() => {
    const fetchKey = buildNotificationRulesFetchKey({
      page: currentPage,
      pageSize,
      search: deferredSearch.trim(),
      category: filterCategory,
      enabled: filterEnabled,
      sortField,
      sortOrder,
    });

    if (fetchKey === initialFetchKeyRef.current) {
      return;
    }

    void fetchRules();
  }, [
    currentPage,
    deferredSearch,
    fetchRules,
    filterCategory,
    filterEnabled,
    pageSize,
    sortField,
    sortOrder,
  ]);

  const parseDayInput = (value: string) =>
    value
      .split(",")
      .map((d) => parseInt(d.trim(), 10))
      .filter((d) => !isNaN(d));

  const parseConditionsInput = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return {};
    return JSON.parse(trimmed);
  };

  const hasAdvancedSettings = (prefill?: NotificationRule) => {
    if (!prefill) return false;

    const hasConditions = JSON.stringify(prefill.conditions || {}) !== "{}";
    return Boolean(
      prefill.escalateTo ||
        prefill.escalateEmail ||
        prefill.escalateMobile ||
        prefill.escalations?.length ||
        hasConditions ||
        (prefill.minIntervalHours ?? 24) !== 24 ||
        (prefill.maxDailyNotifications ?? 3) !== 3 ||
        (prefill.maxEscalationLevels ?? 3) !== 3,
    );
  };

  const initRuleForm = (prefill?: NotificationRule, isDuplicate = false) => {
    setOpenRuleSection(
      prefill && hasAdvancedSettings(prefill) ? "advanced" : "what",
    );

    if (prefill) {
      const baseName = prefill.name || triggerLabel(prefill.triggerType, t);
      setNewRuleForm({
        name: isDuplicate
          ? t("notif.rules.copyName", { name: baseName })
          : baseName,
        description: prefill.description || "",
        triggerType: prefill.triggerType,
        category: prefill.category || "general",
        priority: prefill.priority || "medium",
        leadDaysInput: prefill.leadDays.join(","),
        customLeadDaysInput: (prefill.customLeadDays || []).join(","),
        emailEnabled: prefill.emailEnabled,
        inAppEnabled: prefill.inAppEnabled,
        weekdaysOnly: prefill.weekdaysOnly,
        scheduleStart: prefill.scheduleStart || "09:00",
        scheduleEnd: prefill.scheduleEnd || "17:00",
        timezone: prefill.timezone || "Asia/Manila",
        minIntervalHours: String(prefill.minIntervalHours ?? 24),
        maxDailyNotifications: String(prefill.maxDailyNotifications ?? 3),
        escalateTo: prefill.escalateTo || "",
        escalateEmail: prefill.escalateEmail || "",
        escalateMobile: prefill.escalateMobile || "",
        escalationLevel: String(prefill.escalationLevel ?? 1),
        maxEscalationLevels: String(prefill.maxEscalationLevels ?? 3),
        conditionsInput: JSON.stringify(prefill.conditions || {}, null, 2),
        isTemplate: prefill.isTemplate ?? false,
        emailTemplateId: "",
        escalations: (prefill.escalations || []).map(
          (escalation: any, index: number) => ({
            level: escalation.level ?? index + 1,
            delayHours: String(escalation.delayHours ?? 24),
            escalateTo: escalation.escalateTo || "",
            escalateEmail: escalation.escalateEmail || "",
            escalateMobile: escalation.escalateMobile || "",
            emailEnabled: escalation.emailEnabled ?? true,
            conditionsInput: JSON.stringify(
              escalation.conditions || {},
              null,
              2,
            ),
          }),
        ),
      });
    } else {
      setNewRuleForm({
        name: "",
        description: "",
        triggerType: "SEMESTRAL_DEADLINE",
        category: "deadlines",
        priority: "medium",
        leadDaysInput: "30,15,7",
        customLeadDaysInput: "",
        emailEnabled: true,
        inAppEnabled: true,
        weekdaysOnly: true,
        scheduleStart: "09:00",
        scheduleEnd: "17:00",
        timezone: "Asia/Manila",
        minIntervalHours: "24",
        maxDailyNotifications: "3",
        escalateTo: "",
        escalateEmail: "",
        escalateMobile: "",
        escalationLevel: "1",
        maxEscalationLevels: "3",
        conditionsInput: "{}",
        isTemplate: false,
        emailTemplateId: "",
        escalations: [],
      });
    }
  };

  const getLeadDays = () => parseDayInput(newRuleForm.leadDaysInput);

  const buildRulePayload = () => ({
    name: newRuleForm.name,
    description: newRuleForm.description,
    triggerType: newRuleForm.triggerType,
    category: newRuleForm.category,
    priority: newRuleForm.priority,
    leadDays: getLeadDays(),
    customLeadDays: parseDayInput(newRuleForm.customLeadDaysInput),
    emailEnabled: newRuleForm.emailEnabled,
    inAppEnabled: newRuleForm.inAppEnabled,
    weekdaysOnly: newRuleForm.weekdaysOnly,
    scheduleStart: newRuleForm.scheduleStart || null,
    scheduleEnd: newRuleForm.scheduleEnd || null,
    timezone: newRuleForm.timezone || "Asia/Manila",
    minIntervalHours: parseInt(newRuleForm.minIntervalHours, 10) || 24,
    maxDailyNotifications: parseInt(newRuleForm.maxDailyNotifications, 10) || 3,
    escalateTo: newRuleForm.escalateTo || null,
    escalateEmail: newRuleForm.escalateEmail || null,
    escalateMobile: newRuleForm.escalateMobile || null,
    escalationLevel: parseInt(newRuleForm.escalationLevel, 10) || 1,
    maxEscalationLevels: parseInt(newRuleForm.maxEscalationLevels, 10) || 3,
    conditions: parseConditionsInput(newRuleForm.conditionsInput),
    isTemplate: newRuleForm.isTemplate,
    emailTemplateId: newRuleForm.emailTemplateId || null,
    escalations: newRuleForm.escalations.map((escalation, index) => ({
      level: escalation.level || index + 1,
      delayHours: parseInt(escalation.delayHours, 10) || 24,
      escalateTo: escalation.escalateTo || null,
      escalateEmail: escalation.escalateEmail || null,
      escalateMobile: escalation.escalateMobile || null,
      emailEnabled: escalation.emailEnabled,
      conditions: parseConditionsInput(escalation.conditionsInput),
    })),
  });

  const updateEscalation = (
    index: number,
    updates: Partial<EscalationFormValue>,
  ) => {
    setNewRuleForm((prev) => ({
      ...prev,
      escalations: prev.escalations.map((escalation, escalationIndex) =>
        escalationIndex === index ? { ...escalation, ...updates } : escalation,
      ),
    }));
  };

  const addEscalation = () => {
    setNewRuleForm((prev) => ({
      ...prev,
      escalations: [
        ...prev.escalations,
        emptyEscalation(prev.escalations.length + 1),
      ],
    }));
  };

  const removeEscalation = (index: number) => {
    setNewRuleForm((prev) => ({
      ...prev,
      escalations: prev.escalations
        .filter((_, escalationIndex) => escalationIndex !== index)
        .map((escalation, escalationIndex) => ({
          ...escalation,
          level: escalationIndex + 1,
        })),
    }));
  };

  const handleCreateRule = async () => {
    const leadDays = getLeadDays();
    if (leadDays.length === 0) {
      toast({
        title: t("notif.rules.toast.leadDaysRequired"),
        description: t("notif.rules.toast.leadDaysRequiredDesc"),
        variant: "destructive",
      });
      return;
    }
    setLoading(true);
    try {
      const payload = buildRulePayload();
      const res = await fetch("/api/notifications/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || t("notif.rules.toast.createFailed"));
      }
      await res.json();
      await fetchRules();
      setCreateDialogOpen(false);
      setEditingRule(null);
      toast({ title: t("notif.rules.toast.createSuccess") });
    } catch (error: any) {
      toast({
        title: error.message || t("notif.rules.toast.createFailed"),
        description: error.message?.includes("JSON")
          ? t("notif.rules.toast.checkJson")
          : undefined,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditRule = async () => {
    if (!editingRule) return;
    const leadDays = getLeadDays();
    if (leadDays.length === 0) {
      toast({
        title: t("notif.rules.toast.leadDaysRequired"),
        description: t("notif.rules.toast.leadDaysRequiredDesc"),
        variant: "destructive",
      });
      return;
    }
    setLoading(true);
    try {
      const payload = buildRulePayload();
      const res = await fetch("/api/notifications/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingRule.id,
          ...payload,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || t("notif.rules.toast.updateFailed"));
      }
      await res.json();
      await fetchRules();
      setEditDialogOpen(false);
      setEditingRule(null);
      toast({ title: t("notif.rules.toast.updateSuccess") });
    } catch (error: any) {
      toast({
        title: error.message || t("notif.rules.toast.updateFailed"),
        description: error.message?.includes("JSON")
          ? t("notif.rules.toast.checkJson")
          : undefined,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTestRule = async () => {
    if (!testRuleEmail || !editingRule) return;
    setTestingRule(true);
    try {
      const res = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "EMAIL",
          recipient: testRuleEmail,
          triggerType: editingRule.triggerType,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status === "failed") {
        toast({
          title: t("notif.rules.toast.testFailed"),
          description: data.message,
          variant: "destructive",
        });
      } else if (data.status === "skipped") {
        toast({
          title: t("notif.rules.toast.smtpNotConfigured"),
          description: data.message,
          variant: "destructive",
        });
      } else {
        toast({
          title: t("notif.rules.toast.testSent"),
          description: t("notif.rules.toast.sentTo", { email: testRuleEmail }),
        });
        setTestDialogOpen(false);
        setTestRuleEmail("");
      }
    } catch {
      toast({
        title: t("notif.rules.toast.testFailed"),
        variant: "destructive",
      });
    } finally {
      setTestingRule(false);
    }
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
    setCurrentPage(1);
  };

  const renderSortIcon = (field: string) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown className="ml-1 inline h-3 w-3 text-muted-foreground" />
      );
    }
    return sortOrder === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );
  };

  const toggleRule = async (id: string, enabled: boolean) => {
    try {
      const res = await fetch("/api/notifications/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.rules.toast.updateFailed"),
          description:
            err.error || err.message || t("notif.rules.toast.updateFailedDesc"),
          variant: "destructive",
        });
        return;
      }

      await fetchRules();
      toast({
        title: enabled
          ? t("notif.rules.toast.enabled")
          : t("notif.rules.toast.disabled"),
      });
    } catch {
      toast({
        title: t("notif.rules.toast.updateFailed"),
        variant: "destructive",
      });
    }
  };

  const confirmDeleteRule = (id: string) => {
    setDeletingRuleId(id);
    setDeleteConfirmOpen(true);
  };

  const deleteRule = async () => {
    if (!deletingRuleId) return;
    const id = deletingRuleId;
    setDeleting(true);
    try {
      const res = await fetch(`/api/notifications/rules?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.rules.toast.deleteFailed"),
          description:
            err.error || err.message || t("notif.rules.toast.deleteFailedDesc"),
          variant: "destructive",
        });
        return;
      }

      await fetchRules();
      toast({ title: t("notif.rules.toast.deleteSuccess") });
    } catch {
      toast({
        title: t("notif.rules.toast.deleteFailed"),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
      setDeleteConfirmOpen(false);
      setDeletingRuleId(null);
    }
  };

  const handleBulkOperation = async (operation: string) => {
    if (selectedRules.size === 0) {
      toast({
        title: t("notif.rules.toast.noRulesSelected"),
        variant: "destructive",
      });
      return;
    }

    try {
      const res = await fetch("/api/notifications/rules/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operation,
          ruleIds: Array.from(selectedRules),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t("notif.rules.toast.bulkFailed"),
          description:
            err.error || err.message || t("notif.rules.toast.bulkFailedDesc"),
          variant: "destructive",
        });
        return;
      }

      const data = await res.json();
      toast({
        title: data.message || t("notif.rules.toast.bulkCompleted"),
        description: t("notif.rules.toast.affectedRules", {
          count: data.count,
        }),
      });
      setSelectedRules(new Set());
      await fetchRules();
    } catch {
      toast({
        title: t("notif.rules.toast.bulkFailed"),
        variant: "destructive",
      });
    }
  };

  const handleImport = async (file: File) => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/notifications/rules/import", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || t("notif.rules.toast.importFailed"));
      }

      await fetchRules(1);
      setCurrentPage(1);
      toast({
        title: t("notif.rules.toast.importCompleted"),
        description: t("notif.rules.toast.importSummary", {
          count: payload.imported,
          errors: payload.errors?.length || 0,
        }),
      });
    } catch (error: any) {
      toast({
        title: error.message || t("notif.rules.toast.importFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleCol = (col: keyof typeof visibleCols) => {
    setVisibleCols((prev) => ({ ...prev, [col]: !prev[col] }));
  };

  const toggleRuleSelection = (id: string) => {
    setSelectedRules((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleAllRules = () => {
    if (selectedRules.size === rules.length) {
      setSelectedRules(new Set());
    } else {
      setSelectedRules(new Set(rules.map((rule) => rule.id)));
    }
  };

  const kpiCards = [
    {
      title: t("notif.rules.kpi.total"),
      value: stats.totalRules,
      icon: Bell,
      ...KPI_COLORS.total,
    },
    {
      title: t("notif.rules.kpi.enabled"),
      value: stats.enabledRules,
      icon: CheckCircle2,
      ...KPI_COLORS.success,
    },
    {
      title: t("notif.rules.kpi.disabled"),
      value: stats.disabledRules,
      icon: XCircle,
      ...KPI_COLORS.error,
    },
    {
      title: t("notif.rules.kpi.followUp"),
      value: stats.escalationRules,
      icon: Clock,
      ...KPI_COLORS.info,
    },
  ];

  const renderRuleSection = (
    section: RuleFormSection,
    title: string,
    description: string,
    content: ReactNode,
  ) => {
    const isOpen = openRuleSection === section;

    return (
      <div className="rounded-lg border bg-muted/20">
        <Button
          type="button"
          variant="ghost"
          className="h-auto w-full justify-between gap-3 rounded-lg px-4 py-3 text-left hover:bg-muted/40"
          onClick={() =>
            setOpenRuleSection((current) =>
              current === section ? null : section,
            )
          }
          aria-expanded={isOpen}
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block whitespace-normal text-xs font-normal text-muted-foreground">
              {description}
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </Button>
        {isOpen ? (
          <div className="space-y-4 border-t px-4 py-4">{content}</div>
        ) : null}
      </div>
    );
  };

  const renderRuleFormFields = () => (
    <div className="grid gap-4 py-2">
      {renderRuleSection(
        "what",
        t("notif.rules.section.what"),
        t("notif.rules.section.whatDesc"),
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>{t("notif.rules.form.name")}</Label>
            <Input
              placeholder={t("notif.rules.form.namePlaceholder")}
              value={newRuleForm.name}
              onChange={(e) =>
                setNewRuleForm((p) => ({ ...p, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>{t("notif.rules.form.description")}</Label>
            <Textarea
              placeholder={t("notif.rules.form.descriptionPlaceholder")}
              value={newRuleForm.description}
              onChange={(e) =>
                setNewRuleForm((p) => ({ ...p, description: e.target.value }))
              }
              rows={2}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("notif.rules.form.trigger")}</Label>
            <Select
              value={newRuleForm.triggerType}
              onValueChange={(v) =>
                setNewRuleForm((p) => ({ ...p, triggerType: v }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {supportedTriggerOptions.map((triggerType) => (
                  <SelectItem key={triggerType} value={triggerType}>
                    {triggerLabel(triggerType, t)}
                  </SelectItem>
                ))}
                {!supportedTriggerOptions.includes(
                  newRuleForm.triggerType as (typeof supportedTriggerOptions)[number],
                ) ? (
                  <SelectItem value={newRuleForm.triggerType}>
                    {triggerLabel(newRuleForm.triggerType, t)}
                  </SelectItem>
                ) : null}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {t("notif.rules.form.triggerHelp")}
            </p>
          </div>
          <div className="space-y-2">
            <Label>{t("notif.rules.form.type")}</Label>
            <Select
              value={newRuleForm.category}
              onValueChange={(v) =>
                setNewRuleForm((p) => ({ ...p, category: v }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="deadlines">
                  {categoryLabel("deadlines", t)}
                </SelectItem>
                <SelectItem value="overdue">
                  {categoryLabel("overdue", t)}
                </SelectItem>
                <SelectItem value="confirmations">
                  {categoryLabel("confirmations", t)}
                </SelectItem>
                <SelectItem value="general">
                  {categoryLabel("general", t)}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("notif.rules.form.priority")}</Label>
            <Select
              value={newRuleForm.priority}
              onValueChange={(v) =>
                setNewRuleForm((p) => ({ ...p, priority: v }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="critical">
                  {priorityLabel("critical", t)}
                </SelectItem>
                <SelectItem value="high">{priorityLabel("high", t)}</SelectItem>
                <SelectItem value="medium">
                  {priorityLabel("medium", t)}
                </SelectItem>
                <SelectItem value="low">{priorityLabel("low", t)}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>,
      )}

      {renderRuleSection(
        "when",
        t("notif.rules.section.when"),
        t("notif.rules.section.whenDesc"),
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("notif.rules.form.timezone")}</Label>
              <Input
                placeholder={t("notif.rules.form.timezonePlaceholder")}
                value={newRuleForm.timezone}
                onChange={(e) =>
                  setNewRuleForm((p) => ({ ...p, timezone: e.target.value }))
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("notif.rules.form.timezoneHelp")}
              </p>
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.leadDays")}</Label>
              <Input
                placeholder={t("notif.rules.form.leadDaysPlaceholder")}
                value={newRuleForm.leadDaysInput}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    leadDaysInput: e.target.value,
                  }))
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("notif.rules.form.leadDaysHelp")}
              </p>
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.extraDays")}</Label>
              <Input
                placeholder={t("notif.rules.form.extraDaysPlaceholder")}
                value={newRuleForm.customLeadDaysInput}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    customLeadDaysInput: e.target.value,
                  }))
                }
              />
              <p className="text-xs text-muted-foreground">
                {t("notif.rules.form.extraDaysHelp")}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t("notif.rules.form.earliestSend")}</Label>
              <Input
                type="time"
                value={newRuleForm.scheduleStart}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    scheduleStart: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.latestSend")}</Label>
              <Input
                type="time"
                value={newRuleForm.scheduleEnd}
                onChange={(e) =>
                  setNewRuleForm((p) => ({ ...p, scheduleEnd: e.target.value }))
                }
              />
            </div>
            <div className="flex items-end pb-2 gap-2">
              <Checkbox
                checked={newRuleForm.weekdaysOnly}
                onCheckedChange={(v) =>
                  setNewRuleForm((p) => ({ ...p, weekdaysOnly: !!v }))
                }
              />
              <Label>{t("notif.rules.form.weekdaysOnly")}</Label>
            </div>
          </div>
        </>,
      )}

      {renderRuleSection(
        "how",
        t("notif.rules.section.how"),
        t("notif.rules.section.howDesc"),
        <div className="space-y-2">
          <Label>{t("notif.rules.form.deliveryMethod")}</Label>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={newRuleForm.emailEnabled}
                onCheckedChange={(v) =>
                  setNewRuleForm((p) => ({ ...p, emailEnabled: !!v }))
                }
              />
              <span className="text-sm">{ruleChannelLabel("email", t)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={newRuleForm.inAppEnabled}
                onCheckedChange={(v) =>
                  setNewRuleForm((p) => ({ ...p, inAppEnabled: !!v }))
                }
              />
              <span className="text-sm">{ruleChannelLabel("inApp", t)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={newRuleForm.isTemplate}
                onCheckedChange={(v) =>
                  setNewRuleForm((p) => ({ ...p, isTemplate: !!v }))
                }
              />
              <span className="text-sm">
                {t("notif.rules.form.saveReusable")}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("notif.rules.form.deliveryHelp")}
          </p>
        </div>,
      )}

      {renderRuleSection(
        "advanced",
        t("notif.rules.section.advanced"),
        t("notif.rules.section.advancedDesc"),
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("notif.rules.form.minGap")}</Label>
              <Input
                type="number"
                min={1}
                value={newRuleForm.minIntervalHours}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    minIntervalHours: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.maxDaily")}</Label>
              <Input
                type="number"
                min={1}
                value={newRuleForm.maxDailyNotifications}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    maxDailyNotifications: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.followUpWith")}</Label>
              <Input
                placeholder={t("notif.rules.form.optionalNameRole")}
                value={newRuleForm.escalateTo}
                onChange={(e) =>
                  setNewRuleForm((p) => ({ ...p, escalateTo: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.followUpEmail")}</Label>
              <Input
                type="email"
                placeholder={t("notif.rules.form.optional")}
                value={newRuleForm.escalateEmail}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    escalateEmail: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.followUpMobile")}</Label>
              <Input
                placeholder={t("notif.rules.form.optionalMobile")}
                value={newRuleForm.escalateMobile}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    escalateMobile: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.followUpStep")}</Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={1}
                  value={newRuleForm.escalationLevel}
                  onChange={(e) =>
                    setNewRuleForm((p) => ({
                      ...p,
                      escalationLevel: e.target.value,
                    }))
                  }
                />
                <Input
                  type="number"
                  min={1}
                  value={newRuleForm.maxEscalationLevels}
                  onChange={(e) =>
                    setNewRuleForm((p) => ({
                      ...p,
                      maxEscalationLevels: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t("notif.rules.form.emailLayoutId")}</Label>
              <Input
                placeholder={t("notif.rules.form.optionalTemplateId")}
                value={newRuleForm.emailTemplateId}
                onChange={(e) =>
                  setNewRuleForm((p) => ({
                    ...p,
                    emailTemplateId: e.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("notif.rules.form.advancedConditions")}</Label>
            <Textarea
              rows={4}
              placeholder={t("notif.rules.form.optionalJson")}
              value={newRuleForm.conditionsInput}
              onChange={(e) =>
                setNewRuleForm((p) => ({
                  ...p,
                  conditionsInput: e.target.value,
                }))
              }
            />
            <p className="text-xs text-muted-foreground">
              {t("notif.rules.form.advancedConditionsHelp")}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label>{t("notif.rules.form.followUpSteps")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("notif.rules.form.followUpStepsHelp")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEscalation}
              >
                <Plus className="mr-2 h-4 w-4" />
                {t("notif.rules.form.addFollowUp")}
              </Button>
            </div>
            {newRuleForm.escalations.length === 0 ? (
              <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                {t("notif.rules.form.noFollowUps")}
              </div>
            ) : (
              newRuleForm.escalations.map((escalation, index) => (
                <div
                  key={`${escalation.level}-${index}`}
                  className="rounded-md border p-3 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">
                      {t("notif.rules.form.followUpStepNumber", {
                        number: index + 1,
                      })}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeEscalation(index)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>{t("notif.rules.form.waitHours")}</Label>
                      <Input
                        type="number"
                        min={1}
                        value={escalation.delayHours}
                        onChange={(e) =>
                          updateEscalation(index, {
                            delayHours: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("notif.rules.form.sendFollowUpTo")}</Label>
                      <Input
                        value={escalation.escalateTo}
                        onChange={(e) =>
                          updateEscalation(index, {
                            escalateTo: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("notif.rules.form.followUpEmail")}</Label>
                      <Input
                        type="email"
                        value={escalation.escalateEmail}
                        onChange={(e) =>
                          updateEscalation(index, {
                            escalateEmail: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("notif.rules.form.followUpMobile")}</Label>
                      <Input
                        value={escalation.escalateMobile}
                        onChange={(e) =>
                          updateEscalation(index, {
                            escalateMobile: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={escalation.emailEnabled}
                        onCheckedChange={(v) =>
                          updateEscalation(index, { emailEnabled: !!v })
                        }
                      />
                      <span className="text-sm">
                        {ruleChannelLabel("email", t)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>
                      {t("notif.rules.form.advancedFollowUpConditions")}
                    </Label>
                    <Textarea
                      rows={3}
                      value={escalation.conditionsInput}
                      onChange={(e) =>
                        updateEscalation(index, {
                          conditionsInput: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </>,
      )}
    </div>
  );

  const renderRuleDialogContent = ({
    title,
    description,
    submitLabel,
    onCancel,
    onSubmit,
  }: {
    title: ReactNode;
    description: ReactNode;
    submitLabel: string;
    onCancel: () => void;
    onSubmit: () => void;
  }) => (
    <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0">
      <DialogHeader className="shrink-0 px-6 pb-4 pr-12 pt-6">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-y bg-background px-6 py-4">
        {renderRuleFormFields()}
      </div>
      <DialogFooter className="shrink-0 gap-2 bg-background px-6 py-4 sm:space-x-0">
        <Button
          className="w-full sm:w-auto"
          variant="outline"
          onClick={onCancel}
        >
          {t("notif.rules.cancel")}
        </Button>
        <Button
          className="w-full sm:w-auto"
          onClick={onSubmit}
          disabled={loading}
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );

  return (
    <PageLayout
      header={{
        title: t("notif.settings"),
        description: t("notif.rules.description"),
        actions: (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" asChild>
              <a href={exportRulesUrl} download>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                {t("notif.rules.exportExcel")}
              </a>
            </Button>
            <SpreadsheetImportDialog
              buttonLabel={t("notif.rules.import.buttonLabel")}
              buttonClassName="h-9"
              buttonSize="sm"
              title={t("notif.rules.import.title")}
              description={t("notif.rules.import.description")}
              importLabel={t("notif.rules.import.importLabel")}
              onImport={handleImport}
              templateUrl="/import-templates/notification-rules.csv"
            />
            <Button
              size="sm"
              className="h-9"
              onClick={() => {
                setEditingRule(null);
                initRuleForm();
                setCreateDialogOpen(true);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("notif.rules.addRule")}
            </Button>
          </div>
        ),
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={kpiCards}
    >
      {/* Email setup status */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold mb-0.5">
                {t("notif.rules.emailStatus")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("notif.rules.emailStatusDesc")}
              </p>
            </div>
            {loadingSmtp ? (
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <Skeleton className="h-4 w-24" />
              </div>
            ) : smtpStatus?.configured && smtpStatus?.connection?.success ? (
              <div className="flex items-center gap-2 text-green-600 text-xs font-medium">
                <Wifi className="h-4 w-4" /> {t("notif.rules.emailReady")}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-red-600 text-xs font-medium">
                <WifiOff className="h-4 w-4" />
                {smtpStatus?.configured
                  ? t("notif.rules.emailUnavailable")
                  : t("notif.rules.emailSetupNeeded")}
              </div>
            )}
          </div>
          {smtpStatus &&
            !smtpStatus.configured &&
            smtpStatus.missing?.length > 0 && (
              <p className="mt-2 text-xs text-red-600">
                {t("notif.rules.emailIncomplete")}
              </p>
            )}
          {smtpStatus?.configured &&
            smtpStatus?.connection &&
            !smtpStatus.connection.success && (
              <p className="mt-2 text-xs text-red-600">
                {t("notif.rules.emailConnectionFailed")}
              </p>
            )}
        </CardContent>
      </Card>

      <DataTableFilters
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setCurrentPage(1);
        }}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        hasActiveFilters={filterCategory !== "all" || filterEnabled !== "all"}
        onClearFilters={() => {
          setFilterCategory("all");
          setFilterEnabled("all");
          setCurrentPage(1);
        }}
        filterContent={
          <>
            <FilterField label={t("notif.rules.form.type")}>
              <Select
                value={filterCategory}
                onValueChange={(v) => {
                  setFilterCategory(v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("notif.rules.filters.categoryPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("notif.rules.filters.allCategories")}
                  </SelectItem>
                  <SelectItem value="deadlines">
                    {categoryLabel("deadlines", t)}
                  </SelectItem>
                  <SelectItem value="overdue">
                    {categoryLabel("overdue", t)}
                  </SelectItem>
                  <SelectItem value="confirmations">
                    {categoryLabel("confirmations", t)}
                  </SelectItem>
                  <SelectItem value="general">
                    {categoryLabel("general", t)}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
            <FilterField label={t("notif.rules.status")}>
              <Select
                value={filterEnabled}
                onValueChange={(v) => {
                  setFilterEnabled(v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t("notif.rules.filters.enabledPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    {t("notif.rules.filters.all")}
                  </SelectItem>
                  <SelectItem value="true">
                    {t("notif.rules.enabled")}
                  </SelectItem>
                  <SelectItem value="false">
                    {t("notif.rules.disabled")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
          </>
        }
        visibleColumns={visibleCols}
        onToggleColumn={(col) => toggleCol(col as keyof typeof visibleCols)}
        columnLabels={{
          name: t("notif.rules.columns.reminder"),
          triggerType: t("notif.rules.columns.whenToSend"),
          category: t("notif.rules.columns.type"),
          priority: t("notif.rules.columns.priority"),
          leadDays: t("notif.rules.columns.daysBefore"),
          channels: t("notif.rules.columns.delivery"),
          schedule: t("notif.rules.columns.timeWindow"),
          enabled: t("notif.rules.columns.on"),
          actions: t("notif.rules.columns.actions"),
        }}
        searchPlaceholder={t("notif.rules.filters.searchPlaceholder")}
      />

      {/* Bulk Actions */}
      {selectedRules.size > 0 && (
        <Card>
          <CardContent className="p-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {t("notif.rules.selectedCount", { count: selectedRules.size })}
              </span>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkOperation("enable")}
                >
                  <CheckSquare className="h-4 w-4 mr-1" />{" "}
                  {t("notif.rules.enable")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkOperation("disable")}
                >
                  <Square className="h-4 w-4 mr-1" /> {t("notif.rules.disable")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkOperation("delete")}
                >
                  <Trash2 className="h-4 w-4 mr-1" /> {t("notif.rules.delete")}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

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
                      selectedRules.size === rules.length && rules.length > 0
                    }
                    onCheckedChange={toggleAllRules}
                  />
                </TableHead>
                {visibleCols.name && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("name")}
                  >
                    {t("notif.rules.columns.reminder")} {renderSortIcon("name")}
                  </TableHead>
                )}
                {visibleCols.triggerType && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("triggerType")}
                  >
                    {t("notif.rules.columns.whenToSend")}{" "}
                    {renderSortIcon("triggerType")}
                  </TableHead>
                )}
                {visibleCols.category && (
                  <TableHead>{t("notif.rules.columns.type")}</TableHead>
                )}
                {visibleCols.priority && (
                  <TableHead>{t("notif.rules.columns.priority")}</TableHead>
                )}
                {visibleCols.leadDays && (
                  <TableHead>{t("notif.rules.columns.daysBefore")}</TableHead>
                )}
                {visibleCols.channels && (
                  <TableHead>{t("notif.rules.columns.delivery")}</TableHead>
                )}
                {visibleCols.schedule && (
                  <TableHead>{t("notif.rules.columns.timeWindow")}</TableHead>
                )}
                {visibleCols.enabled && (
                  <TableHead
                    className="cursor-pointer"
                    onClick={() => handleSort("enabled")}
                  >
                    {t("notif.rules.columns.on")} {renderSortIcon("enabled")}
                  </TableHead>
                )}
                {visibleCols.actions && (
                  <TableHead>{t("notif.rules.columns.actions")}</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.length === 0 ? (
                <TableEmptyState
                  colSpan={
                    Object.values(visibleCols).filter(Boolean).length + 1
                  }
                  title={t("notif.rules.emptyTitle")}
                  description={t("notif.rules.emptyDescription")}
                />
              ) : (
                rules.map((rule) => (
                  <TableRow
                    key={rule.id}
                    className={!rule.enabled ? "opacity-50" : ""}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selectedRules.has(rule.id)}
                        onCheckedChange={() => toggleRuleSelection(rule.id)}
                      />
                    </TableCell>
                    {visibleCols.name && (
                      <TableCell className="font-medium">
                        <div>
                          <div className="font-medium flex flex-wrap items-center gap-2">
                            <span>
                              {rule.name || triggerLabel(rule.triggerType, t)}
                            </span>
                            {rule.isTemplate && (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                {t("notif.rules.template")}
                              </Badge>
                            )}
                            {(rule._count?.escalations || 0) > 0 && (
                              <Badge variant="outline" className="text-[10px]">
                                {t("notif.rules.followUpCount", {
                                  count: rule._count?.escalations || 0,
                                })}
                              </Badge>
                            )}
                          </div>
                          {rule.description && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {rule.description}
                            </div>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.triggerType && (
                      <TableCell>{triggerLabel(rule.triggerType, t)}</TableCell>
                    )}
                    {visibleCols.category && (
                      <TableCell>
                        {rule.category && (
                          <Badge
                            className={
                              categoryColors[rule.category] ||
                              "bg-gray-100 text-gray-800"
                            }
                          >
                            {categoryLabel(rule.category, t)}
                          </Badge>
                        )}
                      </TableCell>
                    )}
                    {visibleCols.priority && (
                      <TableCell>
                        <span className="text-sm font-medium">
                          {priorityLabel(rule.priority, t)}
                        </span>
                      </TableCell>
                    )}
                    {visibleCols.leadDays && (
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {rule.leadDays.map((d) => (
                            <Badge
                              key={d}
                              variant="outline"
                              className="text-xs"
                            >
                              {daysLabel(d, t)}
                            </Badge>
                          ))}
                          {(rule.customLeadDays || []).map((d) => (
                            <Badge
                              key={`custom-${d}`}
                              variant="secondary"
                              className="text-xs"
                            >
                              {t("notif.rules.extraDaysCount", { count: d })}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.channels && (
                      <TableCell>
                        <div className="flex gap-2">
                          {rule.emailEnabled && (
                            <Badge variant="outline" className="text-xs">
                              {ruleChannelLabel("email", t)}
                            </Badge>
                          )}
                          {rule.inAppEnabled && (
                            <Badge variant="outline" className="text-xs">
                              {ruleChannelLabel("inApp", t)}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.schedule && (
                      <TableCell>
                        <div className="text-xs">
                          {rule.scheduleStart && rule.scheduleEnd ? (
                            <>
                              {rule.scheduleStart} - {rule.scheduleEnd}
                              {rule.weekdaysOnly && (
                                <span className="text-muted-foreground">
                                  {" "}
                                  ({t("notif.rules.weekdays")})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-muted-foreground">
                              {t("notif.rules.anyTime")}
                            </span>
                          )}
                          {rule.timezone && (
                            <div className="text-muted-foreground mt-1">
                              {rule.timezone}
                            </div>
                          )}
                        </div>
                      </TableCell>
                    )}
                    {visibleCols.enabled && (
                      <TableCell>
                        <Switch
                          checked={rule.enabled}
                          onCheckedChange={(checked) =>
                            toggleRule(rule.id, checked)
                          }
                        />
                      </TableCell>
                    )}
                    {visibleCols.actions && (
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingRule(rule);
                              setTestRuleEmail("");
                              setTestDialogOpen(true);
                            }}
                            aria-label={t("notif.rules.testRule")}
                          >
                            <Play className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              initRuleForm(rule);
                              setEditingRule(rule);
                              setEditDialogOpen(true);
                            }}
                            aria-label={t("notif.rules.editRule")}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => confirmDeleteRule(rule.id)}
                            className="text-red-600 hover:text-red-700"
                            aria-label={t("notif.rules.deleteRule")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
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
          onPageSizeChange={(newSize) => {
            setPageSize(newSize);
            setCurrentPage(1);
          }}
          recordName={t("notif.rules.recordName")}
        />
      </DataTableCard>

      {/* Create / Duplicate Rule Dialog */}
      <Dialog
        open={createDialogOpen}
        onOpenChange={(open) => {
          setCreateDialogOpen(open);
          if (!open) setEditingRule(null);
        }}
      >
        {renderRuleDialogContent({
          title: editingRule
            ? t("notif.rules.copyTitle")
            : t("notif.rules.createTitle"),
          description: editingRule
            ? t("notif.rules.copyDescription")
            : t("notif.rules.createDescription"),
          submitLabel: editingRule
            ? t("notif.rules.createCopy")
            : t("notif.rules.createTitle"),
          onCancel: () => {
            setCreateDialogOpen(false);
            setEditingRule(null);
          },
          onSubmit: handleCreateRule,
        })}
      </Dialog>

      {/* Edit Rule Dialog */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) setEditingRule(null);
        }}
      >
        {renderRuleDialogContent({
          title: t("notif.rules.editTitle"),
          description: (
            <>
              {t("notif.rules.editDescriptionPrefix")}{" "}
              <strong>
                {editingRule?.name ||
                  triggerLabel(editingRule?.triggerType || "", t) ||
                  t("notif.rules.thisRule")}
              </strong>
            </>
          ),
          submitLabel: t("notif.rules.saveChanges"),
          onCancel: () => {
            setEditDialogOpen(false);
            setEditingRule(null);
          },
          onSubmit: handleEditRule,
        })}
      </Dialog>

      {/* Test Rule Dialog */}
      <Dialog
        open={testDialogOpen}
        onOpenChange={(open) => {
          setTestDialogOpen(open);
          if (!open) {
            setEditingRule(null);
            setTestRuleEmail("");
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("notif.rules.testTitle")}</DialogTitle>
            <DialogDescription>
              {t("notif.rules.testDescriptionPrefix")}{" "}
              <strong>
                {editingRule?.name ||
                  triggerLabel(editingRule?.triggerType || "", t) ||
                  t("notif.rules.selectedRule")}
              </strong>
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4">
            {editingRule && (
              <div className="p-3 bg-muted rounded text-sm space-y-1">
                <p>
                  <span className="text-muted-foreground">
                    {t("notif.rules.columns.whenToSend")}:{" "}
                  </span>
                  {triggerLabel(editingRule.triggerType, t)}
                </p>
                <p>
                  <span className="text-muted-foreground">
                    {t("notif.rules.columns.delivery")}:{" "}
                  </span>
                  {[
                    editingRule.emailEnabled && ruleChannelLabel("email", t),
                    editingRule.inAppEnabled && ruleChannelLabel("inApp", t),
                  ]
                    .filter(Boolean)
                    .join(", ") || t("notif.rules.none")}
                </p>
                <p>
                  <span className="text-muted-foreground">
                    {t("notif.rules.testSendBefore")}:{" "}
                  </span>
                  {t("notif.rules.daysList", {
                    days: editingRule.leadDays.join(", "),
                  })}
                </p>
                {editingRule.customLeadDays &&
                  editingRule.customLeadDays.length > 0 && (
                    <p>
                      <span className="text-muted-foreground">
                        {t("notif.rules.form.extraDays")}:{" "}
                      </span>
                      {editingRule.customLeadDays.join(", ")}
                    </p>
                  )}
                {editingRule._count?.escalations ? (
                  <p>
                    <span className="text-muted-foreground">
                      {t("notif.rules.form.followUpSteps")}:{" "}
                    </span>
                    {editingRule._count.escalations}
                  </p>
                ) : null}
              </div>
            )}
            <div className="space-y-2">
              <Label>{t("notif.rules.sendSampleTo")}</Label>
              <Input
                type="email"
                placeholder={t("notif.rules.sendSamplePlaceholder")}
                value={testRuleEmail}
                onChange={(e) => setTestRuleEmail(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestDialogOpen(false)}>
              {t("notif.rules.cancel")}
            </Button>
            <Button
              onClick={handleTestRule}
              disabled={!testRuleEmail || testingRule}
            >
              {testingRule
                ? t("notif.rules.sending")
                : t("notif.rules.sendSample")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteConfirmOpen(false);
            setDeletingRuleId(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("notif.rules.deleteTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("notif.rules.deleteDescription")}
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteConfirmOpen(false);
                setDeletingRuleId(null);
              }}
              disabled={deleting}
            >
              {t("notif.rules.cancel")}
            </Button>
            <Button
              onClick={deleteRule}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("notif.rules.deleting") : t("notif.rules.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}
