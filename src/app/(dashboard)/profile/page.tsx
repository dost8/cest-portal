/** Profile Page Component */
"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
  dashboardTabsTriggerFillClassName,
} from "@/components/ui/tab-styles";
import { roleLabels } from "@/lib/types";
import { PageLayout } from "@/components/layout/page-layout";
import { Pagination } from "@/components/layout/data-table-layout";
import { KPI_COLORS } from "@/components/layout/ui-constants";
import { useTranslation, LOCALE_LABELS } from "@/hooks/use-translation";
import type { Locale } from "@/hooks/use-translation";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { logger } from "@/lib/logger";
import {
  User,
  Mail,
  Shield,
  Building2,
  Phone,
  Pencil,
  X,
  Loader2,
  Check,
  KeyRound,
  Clock,
  Activity,
  Monitor,
  Smartphone,
  Globe,
  Tablet,
  Calendar,
  Download,
  Trash2,
  Eye,
  EyeOff,
  TrendingUp,
  Award,
  ImagePlus,
  Chrome,
  AlertTriangle,
  LogOut,
  RefreshCw,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

type ProfileActivity = {
  id: string;
  action: string;
  resource?: string | null;
  resourceId?: string | null;
  metadata?: string | Record<string, any> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
};

export default function ProfilePage() {
  const { data: session, update } = useSession();
  const { setTheme: setAppTheme } = useTheme();
  const { toast } = useToast();
  const { t, locale, setLocale } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const mfaStateOverrideRef = useRef<boolean | null>(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("profile");
  const [mfaRequiredNotice, setMfaRequiredNotice] = useState(false);

  const [name, setName] = useState(session?.user?.name || "");
  const [email, setEmail] = useState(session?.user?.email || "");
  const [mobile, setMobile] = useState("");
  const [loadedMobile, setLoadedMobile] = useState("");
  const [department, setDepartment] = useState("");
  const [position, setPosition] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");
  const [linkedIn, setLinkedIn] = useState("");
  const [theme, setTheme] = useState("system");
  const [language, setLanguage] = useState("en");
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [inAppNotifications, setInAppNotifications] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState(0);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(
    Boolean(session?.user?.twoFactorEnabled),
  );
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaDisablePassword, setMfaDisablePassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    qrCode: string;
  } | null>(null);
  const [mfaSetupRequested, setMfaSetupRequested] = useState(false);
  const [mfaDisableRequested, setMfaDisableRequested] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState("");

  const [activities, setActivities] = useState<ProfileActivity[]>([]);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(10);
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSessionsCount, setActiveSessionsCount] = useState(0);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(
    null,
  );
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);
  const [revokeAllConfirm, setRevokeAllConfirm] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [expandedSessionGroups, setExpandedSessionGroups] = useState<
    Set<string>
  >(() => new Set());

  const [profileCreatedAt, setProfileCreatedAt] = useState<string | null>(null);
  const [profileLastLogin, setProfileLastLogin] = useState<string | null>(null);
  const [profileLoginCount, setProfileLoginCount] = useState(0);
  const [profileActive, setProfileActive] = useState(true);

  const applyMfaState = (nextState: boolean) => {
    const pendingOverride = mfaStateOverrideRef.current;
    if (pendingOverride !== null && pendingOverride !== nextState) return;

    setTwoFactorEnabled(nextState);
    if (pendingOverride === nextState) {
      mfaStateOverrideRef.current = null;
    }
  };

  const mfaSetupInProgress =
    !twoFactorEnabled && (mfaSetupRequested || Boolean(mfaSetup));
  const mfaDisableInProgress = twoFactorEnabled && mfaDisableRequested;
  const mfaToggleChecked = twoFactorEnabled
    ? !mfaDisableRequested
    : mfaSetupInProgress;
  const mfaStatusText = mfaSetupInProgress
    ? "Complete setup to enable authenticator verification."
    : mfaDisableInProgress
      ? "Confirm below to disable authenticator verification."
      : twoFactorEnabled
        ? "Authenticator verification is enabled for this account."
        : "Authenticator verification is not enabled yet.";
  const mfaBadgeLabel = mfaSetupInProgress
    ? "Setup pending"
    : mfaDisableInProgress
      ? "Disable pending"
      : twoFactorEnabled
        ? "Enabled"
        : "Disabled";

  // Load profile data once on mount and send a heartbeat to ensure session is tracked
  useEffect(() => {
    loadProfileData();
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "security") setActiveTab("security");
    if (params.get("mfaRequired") === "1") setMfaRequiredNotice(true);
    // Heartbeat is now handled globally by SessionMonitor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync profile identity fields from session when it loads
  useEffect(() => {
    if (session?.user?.name && !name) {
      setName(session.user.name);
    }
    if (session?.user?.email && !email) {
      setEmail(session.user.email);
    }
    if (typeof session?.user?.twoFactorEnabled === "boolean") {
      applyMfaState(session.user.twoFactorEnabled);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session?.user?.name,
    session?.user?.email,
    session?.user?.twoFactorEnabled,
  ]);

  // Load tab-specific data when tab changes
  useEffect(() => {
    if (activeTab === "activity") loadActivities();
    if (activeTab === "security") loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const loadProfileData = async () => {
    try {
      const res = await fetch("/api/profile");
      if (!res.ok) return;
      const data = await res.json();
      if (data.name !== undefined) setName(data.name || "");
      if (data.email !== undefined) setEmail(data.email || "");
      if (data.mobile !== undefined) {
        setLoadedMobile(data.mobile || "");
        setMobile(data.mobile || "");
      }
      if (data.department !== undefined) setDepartment(data.department || "");
      if (data.position !== undefined) setPosition(data.position || "");
      if (data.location !== undefined) setLocation(data.location || "");
      if (data.bio !== undefined) setBio(data.bio || "");
      if (data.linkedIn !== undefined) setLinkedIn(data.linkedIn || "");
      if (data.theme !== undefined) {
        const nextTheme = data.theme || "system";
        setTheme(nextTheme);
        setAppTheme(nextTheme);
      }
      if (data.language !== undefined) setLanguage(data.language || "en");
      if (data.notifications) {
        try {
          const notifs =
            typeof data.notifications === "string"
              ? JSON.parse(data.notifications)
              : data.notifications;
          setEmailNotifications(notifs.email ?? true);
          setInAppNotifications(notifs.inApp ?? true);
        } catch {
          // Invalid JSON, use defaults
        }
      }
      if (data.createdAt) setProfileCreatedAt(data.createdAt);
      if (data.lastLogin) setProfileLastLogin(data.lastLogin);
      if (data.loginCount !== undefined) setProfileLoginCount(data.loginCount);
      if (data.active !== undefined) setProfileActive(data.active);
      if (data.twoFactorEnabled !== undefined)
        applyMfaState(Boolean(data.twoFactorEnabled));
    } catch (error) {
      logger.error("Failed to load profile data:", error);
    }
  };

  const loadActivities = async (
    page = activityPage,
    pageSize = activityPageSize,
  ) => {
    if (activeTab !== "activity") return;
    setLoadingActivities(true);
    try {
      const offset = (page - 1) * pageSize;
      const res = await fetch(
        `/api/profile/activity?limit=${pageSize}&offset=${offset}`,
      );
      const data = await res.json();
      setActivities(data.activities || []);
      setActivityTotal(data.total || 0);
    } catch (error) {
      logger.error("Failed to load activities:", error);
    } finally {
      setLoadingActivities(false);
    }
  };

  const handleActivityPageChange = (page: number) => {
    setActivityPage(page);
    loadActivities(page, activityPageSize);
  };

  const handleActivityPageSizeChange = (size: number) => {
    setActivityPageSize(size);
    setActivityPage(1);
    loadActivities(1, size);
  };

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch(`/api/profile/sessions?limit=25`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Failed to load sessions");
      }
      const data = await res.json();
      setSessions(data.sessions || []);
      if (data.activeCount !== undefined)
        setActiveSessionsCount(data.activeCount);
    } catch (error) {
      logger.error("Failed to load sessions:", error);
    } finally {
      setLoadingSessions(false);
    }
  };

  const calculatePasswordStrength = (password: string) => {
    let strength = 0;
    if (password.length >= 8) strength += 25;
    if (password.length >= 12) strength += 25;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) strength += 25;
    if (/[0-9]/.test(password)) strength += 12.5;
    if (/[^a-zA-Z0-9]/.test(password)) strength += 12.5;
    setPasswordStrength(strength);
  };

  const validateAvatarFile = (file: File): string | null => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/gif",
    ];
    if (!allowedTypes.includes(file.type)) {
      return "Invalid file type. Only JPEG, PNG, WebP and GIF are allowed.";
    }
    if (file.size > 5 * 1024 * 1024) {
      return "File too large. Maximum size is 5MB.";
    }
    return null;
  };

  const handleAvatarFileSelect = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const err = validateAvatarFile(file);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPreviewFile(file);
    event.target.value = "";
  };

  const handleAvatarCancelPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewFile(null);
  };

  const handleAvatarConfirmUpload = async () => {
    if (!previewFile) return;
    setUploadingAvatar(true);
    const formData = new FormData();
    formData.append("file", previewFile);
    try {
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setPreviewFile(null);
      await update({ avatar: data.avatarUrl });
      toast({
        title: t("profile.avatarUpdated"),
      });
    } catch (error: any) {
      toast({
        title: error.message || t("profile.uploadFailed"),
        variant: "destructive",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAvatarRemove = async () => {
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      await update({ avatar: null });
      toast({
        title: t("profile.avatarRemoved"),
      });
    } catch (error: any) {
      toast({
        title: error.message || t("profile.removeFailed"),
        variant: "destructive",
      });
    }
  };

  const handleRevokeSession = async (sessionIds: string[]) => {
    if (sessionIds.length === 0) return;
    const primarySessionId = sessionIds[0];
    setRevokingSessionId(primarySessionId);
    const revokedSet = new Set(sessionIds);
    setSessions((prev: any[]) =>
      prev.map((s: any) =>
        revokedSet.has(s.id) ? { ...s, isActive: false } : s,
      ),
    );
    setActiveSessionsCount((prev) => Math.max(0, prev - sessionIds.length));
    try {
      const res = await fetch(
        `/api/profile/sessions?sessionIds=${encodeURIComponent(sessionIds.join(","))}`,
        {
          method: "DELETE",
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      await loadSessions();
      toast({
        title: t("security.sessionRevoked"),
      });
    } catch (error: any) {
      await loadSessions();
      toast({
        title: error.message || t("security.revokeFailed"),
        variant: "destructive",
      });
    } finally {
      setRevokingSessionId(null);
      setRevokeConfirmId(null);
    }
  };

  const handleRevokeAllSessions = async () => {
    setRevokingAll(true);
    try {
      const res = await fetch("/api/profile/sessions", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);

      setSessions((prev: any[]) =>
        prev.map((s: any) => (s.isCurrent ? s : { ...s, isActive: false })),
      );
      setActiveSessionsCount(1);
      await loadSessions();
      toast({
        title: t("security.allSessionsRevoked"),
      });
    } catch (error: any) {
      toast({
        title: error.message || t("security.revokeAllFailed"),
        variant: "destructive",
      });
    } finally {
      setRevokingAll(false);
      setRevokeAllConfirm(false);
    }
  };

  const toggleSessionGroup = (groupId: string) => {
    setExpandedSessionGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const handleExportData = async () => {
    try {
      const res = await fetch("/api/profile/export");
      if (!res.ok) {
        let message = t("security.exportFailed");
        try {
          const data = await res.json();
          message = data.message || message;
        } catch {}
        throw new Error(message);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("content-disposition");
      const filenameMatch = disposition?.match(/filename=\"(.+?)\"/i);
      a.download = filenameMatch?.[1] || "my-data.json";
      a.click();
      window.URL.revokeObjectURL(url);
      toast({
        title: t("security.exportData"),
      });
    } catch (error: any) {
      toast({
        title: error.message || t("security.exportFailed"),
        variant: "destructive",
      });
    }
  };

  const getPasswordStrengthTextColor = () => {
    if (passwordStrength < 30) return "text-red-500";
    if (passwordStrength < 60) return "text-yellow-500";
    if (passwordStrength < 80) return "text-blue-500";
    return "text-green-500";
  };

  const getPasswordStrengthText = () => {
    if (passwordStrength < 30) return t("password.weak");
    if (passwordStrength < 60) return t("password.fair");
    if (passwordStrength < 80) return t("password.good");
    return t("password.strong");
  };

  const formatRelativeTime = (date: string) => {
    const now = new Date();
    const past = new Date(date);
    const diffInSeconds = Math.floor((now.getTime() - past.getTime()) / 1000);

    if (diffInSeconds < 60) return t("time.justNow");
    if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      if (locale === "en" && minutes === 1) return "1 minute ago";
      return t("time.minutesAgo", { count: minutes });
    }
    if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      if (locale === "en" && hours === 1) return "1 hour ago";
      return t("time.hoursAgo", { count: hours });
    }
    if (diffInSeconds < 2592000) {
      const days = Math.floor(diffInSeconds / 86400);
      if (locale === "en" && days === 1) return "1 day ago";
      return t("time.daysAgo", { count: days });
    }
    return past.toLocaleDateString();
  };

  const getAccountAge = (dateString: string) => {
    if (!dateString) return t("profile.kpi.unknown");
    const now = new Date();
    const created = new Date(dateString);
    const diffInSeconds = Math.floor(
      (now.getTime() - created.getTime()) / 1000,
    );

    if (diffInSeconds < 60) return t("time.justNow");
    if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes} ${minutes === 1 ? t("time.unit.minute") : t("time.unit.minutes")}`;
    }
    if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours} ${hours === 1 ? t("time.unit.hour") : t("time.unit.hours")}`;
    }
    const days = Math.floor(diffInSeconds / 86400);
    if (days < 30)
      return `${days} ${days === 1 ? t("time.unit.day") : t("time.unit.days")}`;

    if (days < 365) {
      const months = Math.floor(days / 30);
      return `${months} ${months === 1 ? t("time.unit.month") : t("time.unit.months")}`;
    }

    const years = Math.floor(days / 365);
    const remainingMonths = Math.floor((days % 365) / 30);

    if (remainingMonths > 0) {
      return `${years} ${years === 1 ? t("time.unit.year") : t("time.unit.years")}, ${remainingMonths} ${remainingMonths === 1 ? t("time.unit.month") : t("time.unit.months")}`;
    }
    return `${years} ${years === 1 ? t("time.unit.year") : t("time.unit.years")}`;
  };

  const getDeviceIcon = (deviceType?: string) => {
    if (deviceType === "mobile") return Smartphone;
    if (deviceType === "tablet") return Tablet;
    return Monitor;
  };

  const parseActivityMetadata = (metadata: ProfileActivity["metadata"]) => {
    if (!metadata) return {};
    if (typeof metadata !== "string") return metadata;
    try {
      return JSON.parse(metadata);
    } catch {
      return {};
    }
  };

  const parseUserAgent = (userAgent?: string | null) => {
    let browser = t("security.unknownBrowser");
    let os = t("security.unknownOS");

    if (!userAgent) return { browser, os };

    if (userAgent.includes("Edg/")) browser = "Edge";
    else if (userAgent.includes("OPR/") || userAgent.includes("Opera"))
      browser = "Opera";
    else if (userAgent.includes("Chrome/") && !userAgent.includes("Chromium"))
      browser = "Chrome";
    else if (userAgent.includes("Firefox/")) browser = "Firefox";
    else if (userAgent.includes("Safari/") && !userAgent.includes("Chrome"))
      browser = "Safari";

    if (userAgent.includes("Windows")) os = "Windows";
    else if (userAgent.includes("Mac OS X")) os = "macOS";
    else if (userAgent.includes("Android")) os = "Android";
    else if (userAgent.includes("iPhone") || userAgent.includes("iPad"))
      os = "iOS";
    else if (userAgent.includes("Linux")) os = "Linux";

    return { browser, os };
  };

  const formatActivityLabel = (value?: string | null) => {
    if (!value) return "-";
    return value
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .replace(/\bMfa\b/g, "MFA")
      .replace(/\bIp\b/g, "IP")
      .replace(/\bId\b/g, "ID");
  };

  const getActivityIcon = (action: string) => {
    const normalized = action.toLowerCase();
    if (normalized.includes("logout") || normalized.includes("revoked"))
      return LogOut;
    if (normalized.includes("login") || normalized.includes("email"))
      return KeyRound;
    if (normalized.includes("password") || normalized.includes("mfa"))
      return Shield;
    if (
      normalized.includes("export") ||
      normalized.includes("download") ||
      normalized.includes("report")
    )
      return Download;
    if (
      normalized.includes("avatar") ||
      normalized.includes("photo") ||
      normalized.includes("upload")
    )
      return ImagePlus;
    if (normalized.includes("delete") || normalized.includes("remove"))
      return Trash2;
    if (normalized.includes("update") || normalized.includes("change"))
      return Pencil;
    if (normalized.includes("create")) return Check;
    return Activity;
  };

  const getActivityToneClassName = (action: string) => {
    const normalized = action.toLowerCase();
    if (
      normalized.includes("delete") ||
      normalized.includes("remove") ||
      normalized.includes("revoked")
    ) {
      return "bg-red-500/10 text-red-600 ring-red-500/20";
    }
    if (
      normalized.includes("password") ||
      normalized.includes("mfa") ||
      normalized.includes("login") ||
      normalized.includes("logout")
    ) {
      return "bg-blue-500/10 text-blue-600 ring-blue-500/20";
    }
    if (
      normalized.includes("export") ||
      normalized.includes("download") ||
      normalized.includes("report")
    ) {
      return "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20";
    }
    if (
      normalized.includes("update") ||
      normalized.includes("change") ||
      normalized.includes("upload")
    ) {
      return "bg-amber-500/10 text-amber-600 ring-amber-500/20";
    }
    return "bg-primary/10 text-primary ring-primary/20";
  };

  const mergedSessions = Object.values(
    sessions.reduce((acc: Record<string, any>, sess: any) => {
      const key = sess.ipAddress || "unknown_ip";
      if (!acc[key]) {
        acc[key] = {
          ...sess,
          groupId: key,
          sessions: [sess],
          revokeIds: sess.isCurrent ? [] : [sess.id],
          sessionCount: 1,
          activeSessionCount: sess.isActive ? 1 : 0,
          lastSeen: sess.lastSeen,
          createdAt: sess.createdAt,
        };
      } else {
        acc[key].sessions.push(sess);
        acc[key].sessionCount += 1;
        if (sess.isActive) acc[key].activeSessionCount += 1;
        if (!sess.isCurrent) acc[key].revokeIds.push(sess.id);
        if (new Date(sess.lastSeen) > new Date(acc[key].lastSeen))
          acc[key].lastSeen = sess.lastSeen;
        if (new Date(sess.createdAt) < new Date(acc[key].createdAt))
          acc[key].createdAt = sess.createdAt;
        acc[key].isActive = acc[key].isActive || sess.isActive;
        acc[key].isCurrent = acc[key].isCurrent || sess.isCurrent;
        acc[key].isExpired = acc[key].isExpired && sess.isExpired;
      }
      return acc;
    }, {}),
  )
    .map((group: any) => ({
      ...group,
      sessions: group.sessions.sort(
        (a: any, b: any) =>
          new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime(),
      ),
    }))
    .sort(
      (a: any, b: any) =>
        new Date(b.lastSeen).getTime() - new Date(a.lastSeen).getTime(),
    );

  const activityTotalPages = Math.ceil(activityTotal / activityPageSize);
  const initials =
    (name || session?.user?.name)
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U";
  const currentAvatarSrc =
    previewUrl ||
    (session?.user?.avatar?.trim() ? session.user.avatar : undefined);

  const handleEdit = () => {
    setName(name || session?.user?.name || "");
    setEmail(email || session?.user?.email || "");
    setMobile(loadedMobile);
    setError("");
    setEditing(true);
  };

  const handleCancel = () => {
    setEditing(false);
    handleAvatarCancelPreview();
    setChangingPassword(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    loadProfileData();
  };

  const handleSave = async () => {
    setError("");

    if (changingPassword) {
      if (newPassword !== confirmPassword) {
        setError(t("password.noMatch"));
        return;
      }
      if (newPassword.length < 8) {
        setError(t("password.tooShort"));
        return;
      }
    }

    setSaving(true);
    try {
      const body: Record<string, any> = { name: name || session?.user?.name };
      body.email = email || session?.user?.email;
      body.mobile = mobile || null;
      body.department = department || null;
      body.position = position || null;
      body.location = location || null;
      body.bio = bio || null;
      body.linkedIn = linkedIn || null;
      body.theme = theme;
      body.language = language;

      body.preferences = JSON.stringify({
        email: emailNotifications,
        inApp: inAppNotifications,
      });

      if (changingPassword && currentPassword && newPassword) {
        body.currentPassword = currentPassword;
        body.newPassword = newPassword;
      }

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || t("profile.updateFailed"));
        return;
      }

      if (data.name !== undefined) setName(data.name || "");
      if (data.email !== undefined) setEmail(data.email || "");
      if (data.mobile !== undefined) {
        setLoadedMobile(data.mobile || "");
        setMobile(data.mobile || "");
      }
      await update({ name: data.name, email: data.email });
      toast({
        title: t("profile.profileUpdated"),
      });
      setEditing(false);
      setChangingPassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setError(t("common.unexpectedError"));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreferences = async () => {
    setError("");
    setSaving(true);
    try {
      const body: Record<string, any> = {
        theme,
        language,
        preferences: JSON.stringify({
          email: emailNotifications,
          inApp: inAppNotifications,
        }),
      };

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({
          title: data.message || t("preferences.saveFailed"),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: t("profile.preferenceSaved"),
      });
    } catch {
      toast({
        title: t("common.unexpectedError"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartMfaSetup = async () => {
    setMfaError("");
    if (!mfaPassword) {
      setMfaError("Enter your current password to start MFA setup.");
      return;
    }

    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: mfaPassword }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "MFA setup failed.");
      }

      setMfaSetup({ secret: data.secret, qrCode: data.qrCode });
      setMfaCode("");
      setMfaPassword("");
    } catch (error: any) {
      setMfaError(error.message || "MFA setup failed.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleMfaToggleChange = (checked: boolean) => {
    if (mfaBusy) return;

    setMfaError("");
    if (checked) {
      setMfaDisableRequested(false);
      setMfaDisablePassword("");
      if (!twoFactorEnabled) {
        setMfaSetupRequested(true);
      }
      return;
    }

    if (twoFactorEnabled) {
      setMfaDisableRequested(true);
      return;
    }

    setMfaSetupRequested(false);
    setMfaSetup(null);
    setMfaPassword("");
    setMfaCode("");
  };

  const handleVerifyMfaSetup = async () => {
    setMfaError("");
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      setMfaError("Enter the 6-digit authenticator code.");
      return;
    }

    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "MFA verification failed.");
      }

      const nextTwoFactorEnabled =
        data?.twoFactorEnabled === undefined
          ? true
          : Boolean(data.twoFactorEnabled);
      mfaStateOverrideRef.current = nextTwoFactorEnabled;
      setMfaSetup(null);
      setMfaSetupRequested(false);
      setMfaCode("");
      setMfaRequiredNotice(false);
      await update({ twoFactorEnabled: nextTwoFactorEnabled });
      setTwoFactorEnabled(nextTwoFactorEnabled);
      toast({ title: "Two-factor authentication enabled" });
    } catch (error: any) {
      setMfaError(error.message || "MFA verification failed.");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableMfa = async () => {
    setMfaError("");
    if (!mfaDisablePassword || !/^\d{6}$/.test(mfaCode.trim())) {
      setMfaError("Enter your password and current authenticator code.");
      return;
    }

    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: mfaDisablePassword,
          code: mfaCode.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "MFA disable failed.");
      }

      const nextTwoFactorEnabled =
        data?.twoFactorEnabled === undefined
          ? false
          : Boolean(data.twoFactorEnabled);
      mfaStateOverrideRef.current = nextTwoFactorEnabled;
      setMfaDisableRequested(false);
      setMfaDisablePassword("");
      setMfaCode("");
      await update({ twoFactorEnabled: nextTwoFactorEnabled });
      setTwoFactorEnabled(nextTwoFactorEnabled);
      toast({ title: "Two-factor authentication disabled" });
    } catch (error: any) {
      setMfaError(error.message || "MFA disable failed.");
    } finally {
      setMfaBusy(false);
    }
  };

  return (
    <PageLayout
      header={{
        title: t("profile.title"),
        description: t("profile.description"),
        actions:
          activeTab === "profile" ? (
            editing ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={handleCancel}
                  disabled={saving}
                  size="sm"
                  className="h-9 gap-2"
                >
                  <X className="h-4 w-4" />
                  {t("common.cancel")}
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  size="sm"
                  className="h-9 bg-primary hover:bg-primary/90 text-white font-semibold"
                >
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {t("profile.saveChanges")}
                </Button>
              </div>
            ) : (
              <Button
                onClick={handleEdit}
                variant="outline"
                size="sm"
                className="h-9"
              >
                <Pencil className="mr-2 h-4 w-4" />
                {t("profile.editProfile")}
              </Button>
            )
          ) : activeTab === "preferences" ? (
            <Button
              onClick={handleSavePreferences}
              disabled={saving}
              size="sm"
              className="h-9 bg-primary hover:bg-primary/90 text-white font-semibold"
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("preferences.savePreferences")}
            </Button>
          ) : undefined,
      }}
      kpiGridClassName="grid-cols-2 sm:grid-cols-4"
      kpiCards={[
        {
          title: t("profile.kpi.accountAge"),
          value: profileCreatedAt
            ? getAccountAge(profileCreatedAt)
            : t("profile.kpi.unknown"),
          icon: Clock,
          ...KPI_COLORS.blue,
        },
        {
          title: t("profile.kpi.lastLogin"),
          value: profileLastLogin
            ? formatRelativeTime(profileLastLogin)
            : t("profile.kpi.never"),
          icon: Activity,
          ...KPI_COLORS.green,
        },
        {
          title: t("profile.kpi.loginCount"),
          value: profileLoginCount.toString(),
          icon: TrendingUp,
          ...KPI_COLORS.purple,
        },
        {
          title: t("profile.kpi.accountStatus"),
          value: profileActive ? t("common.active") : t("common.inactive"),
          icon: Shield,
          ...(profileActive ? KPI_COLORS.emerald : KPI_COLORS.red),
        },
      ]}
    >
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList
          className={`grid w-full grid-cols-2 overflow-hidden sm:grid-cols-4 ${dashboardTabsListClassName}`}
        >
          <TabsTrigger
            value="profile"
            className={`${dashboardTabsTriggerClassName} ${dashboardTabsTriggerFillClassName}`}
          >
            {t("profile.tab.profile")}
          </TabsTrigger>
          <TabsTrigger
            value="preferences"
            className={`${dashboardTabsTriggerClassName} ${dashboardTabsTriggerFillClassName}`}
          >
            {t("profile.tab.preferences")}
          </TabsTrigger>
          <TabsTrigger
            value="security"
            className={`${dashboardTabsTriggerClassName} ${dashboardTabsTriggerFillClassName}`}
          >
            {t("profile.tab.security")}
          </TabsTrigger>
          <TabsTrigger
            value="activity"
            className={`${dashboardTabsTriggerClassName} ${dashboardTabsTriggerFillClassName}`}
          >
            {t("profile.tab.activity")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("profile.profileInfo")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Avatar Section */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                {/* Avatar */}
                <div className="flex flex-col items-center gap-2">
                  <div className="relative rounded-full">
                    <Avatar className="h-20 w-20 ring-2 ring-border shadow-sm">
                      {currentAvatarSrc ? (
                        <AvatarImage src={currentAvatarSrc} />
                      ) : null}
                      <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>

                    {/* Hidden file input */}
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                      onChange={handleAvatarFileSelect}
                      className="hidden"
                      disabled={!editing || uploadingAvatar}
                      aria-label={t("profile.uploadAvatarImage")}
                    />
                  </div>
                </div>

                {/* Right-side info or preview confirmation */}
                {previewUrl ? (
                  <div className="flex flex-col gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {t("profile.newPhotoSelected")}
                      </p>
                      <p className="mt-0.5 max-w-[220px] truncate text-xs text-muted-foreground sm:max-w-[260px]">
                        {previewFile?.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {previewFile
                          ? `${(previewFile.size / 1024).toFixed(0)} KB`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        size="sm"
                        onClick={handleAvatarConfirmUpload}
                        disabled={uploadingAvatar}
                        className="h-8 w-full text-xs sm:w-auto"
                      >
                        {uploadingAvatar ? (
                          <>
                            {" "}
                            <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
                            {t("profile.uploading")}
                          </>
                        ) : (
                          <>
                            <Check className="h-3 w-3 mr-1.5" />
                            {t("profile.savePhoto")}
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleAvatarCancelPreview}
                        disabled={uploadingAvatar}
                        className="h-8 w-full text-xs sm:w-auto"
                      >
                        <X className="h-3 w-3 mr-1.5" />
                        {t("common.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <h3 className="text-lg font-semibold">
                      {name || session?.user?.name}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {roleLabels[session?.user?.role || ""] ||
                        session?.user?.role}
                    </p>
                    {editing && (
                      <div className="mt-2 space-y-2">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {t("profile.photoInfo")}
                          <br />
                          {t("profile.photoFormats")}
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => avatarInputRef.current?.click()}
                            disabled={uploadingAvatar}
                          >
                            <ImagePlus className="h-3.5 w-3.5 mr-1.5" />
                            {t("profile.uploadPhoto")}
                          </Button>
                          {session?.user?.avatar && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs text-muted-foreground hover:text-destructive"
                              onClick={handleAvatarRemove}
                              disabled={uploadingAvatar}
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                              {t("profile.removePhoto")}
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              {editing ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label>{t("profile.fullName")}</Label>
                      <Input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="border-border focus-visible:ring-ring"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("profile.email")}</Label>
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="border-border focus-visible:ring-ring"
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("profile.emailNoChange")}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("profile.mobile")}</Label>
                      <Input
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder={t("profile.mobilePlaceholder")}
                        className="border-border focus-visible:ring-ring"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("profile.department")}</Label>
                      <Input
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder={t("profile.departmentPlaceholder")}
                        className="border-border focus-visible:ring-ring"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("profile.position")}</Label>
                      <Input
                        value={position}
                        onChange={(e) => setPosition(e.target.value)}
                        placeholder={t("profile.positionPlaceholder")}
                        className="border-border focus-visible:ring-ring"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t("profile.location")}</Label>
                      <Input
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder={t("profile.locationPlaceholder")}
                        className="border-border focus-visible:ring-ring"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>{t("profile.bio")}</Label>
                    <Textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder={t("profile.bioPlaceholder")}
                      className="border-border focus-visible:ring-ring min-h-[100px]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>{t("profile.linkedIn")}</Label>
                    <Input
                      value={linkedIn}
                      onChange={(e) => setLinkedIn(e.target.value)}
                      placeholder={t("profile.linkedInPlaceholder")}
                      className="border-border focus-visible:ring-ring"
                    />
                  </div>

                  <Separator />

                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setChangingPassword(!changingPassword)}
                      className="flex items-center gap-2 text-sm text-primary hover:underline"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {changingPassword
                        ? t("password.cancelChange")
                        : t("password.changePassword")}
                    </button>

                    {changingPassword && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <Label>{t("password.current")}</Label>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              value={currentPassword}
                              onChange={(e) =>
                                setCurrentPassword(e.target.value)
                              }
                              placeholder={t("password.currentPlaceholder")}
                              className="border-border focus-visible:ring-ring pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label>{t("password.new")}</Label>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              value={newPassword}
                              onChange={(e) => {
                                setNewPassword(e.target.value);
                                calculatePasswordStrength(e.target.value);
                              }}
                              placeholder={t("password.newPlaceholder")}
                              className="border-border focus-visible:ring-ring pr-10"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                          {newPassword && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span>{t("password.strength")}</span>
                                <span
                                  className={`font-medium ${getPasswordStrengthTextColor()}`}
                                >
                                  {getPasswordStrengthText()}
                                </span>
                              </div>
                              <Progress
                                value={passwordStrength}
                                className="h-2"
                              />
                            </div>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <Label>{t("password.confirm")}</Label>
                          <Input
                            type={showPassword ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder={t("password.confirmPlaceholder")}
                            className="border-border focus-visible:ring-ring"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {[
                    {
                      icon: User,
                      label: t("profile.fullName"),
                      value: name || session?.user?.name || "-",
                    },
                    {
                      icon: Mail,
                      label: t("profile.email"),
                      value: email || session?.user?.email || "-",
                    },
                    {
                      icon: Shield,
                      label: t("profile.role"),
                      value:
                        roleLabels[session?.user?.role || ""] ||
                        session?.user?.role ||
                        "-",
                    },
                    {
                      icon: Building2,
                      label: t("profile.organization"),
                      value: "DOST Region VIII - Eastern Visayas",
                    },
                    {
                      icon: Phone,
                      label: t("profile.mobile"),
                      value: loadedMobile || "-",
                    },
                    {
                      icon: Building2,
                      label: t("profile.department"),
                      value: department || "-",
                    },
                    {
                      icon: Award,
                      label: t("profile.position"),
                      value: position || "-",
                    },
                    {
                      icon: Globe,
                      label: t("profile.location"),
                      value: location || "-",
                    },
                  ].map(({ icon: Icon, label, value }) => (
                    <div
                      key={label}
                      className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 flex-shrink-0">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="text-sm font-medium text-foreground dark:text-white">
                          {value}
                        </p>
                      </div>
                    </div>
                  ))}

                  {bio && (
                    <div className="py-4">
                      <div className="flex items-center gap-4">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 flex-shrink-0">
                          <User className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1">
                          <p className="text-xs text-muted-foreground">
                            {t("profile.bio")}
                          </p>
                          <p className="text-sm font-medium text-foreground dark:text-white mt-1">
                            {bio}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {t("preferences.title")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>{t("preferences.theme")}</Label>
                    <Select
                      value={theme}
                      onValueChange={(val) => {
                        setTheme(val);
                        setAppTheme(val);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={t("preferences.chooseTheme")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="system">
                          {t("preferences.theme.system")}
                        </SelectItem>
                        <SelectItem value="light">
                          {t("preferences.theme.light")}
                        </SelectItem>
                        <SelectItem value="dark">
                          {t("preferences.theme.dark")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("preferences.language")}</Label>
                    <Select
                      value={language}
                      onValueChange={(val) => {
                        setLanguage(val);
                        setLocale(val as Locale);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={t("preferences.chooseLanguage")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(LOCALE_LABELS) as Locale[]).map((key) => (
                          <SelectItem key={key} value={key}>
                            {LOCALE_LABELS[key]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-medium">
                    {t("preferences.notifications")}
                  </h3>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label className="text-sm">
                          {t("preferences.emailNotif")}
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          {t("preferences.emailNotifDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={emailNotifications}
                        onCheckedChange={setEmailNotifications}
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label className="text-sm">
                          {t("preferences.inAppNotif")}
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          {t("preferences.inAppNotifDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={inAppNotifications}
                        onCheckedChange={setInAppNotifications}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Two-Factor Authentication</CardTitle>
              <CardDescription>
                Protect privileged actions with a time-based authenticator code.
              </CardDescription>
            </CardHeader>
            <CardContent className="min-w-0 space-y-4">
              {mfaRequiredNotice && !twoFactorEnabled && (
                <div className="flex min-w-0 items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  MFA is required for privileged accounts before continuing.
                </div>
              )}

              {mfaError && (
                <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  {mfaError}
                </div>
              )}

              <div className="flex min-w-0 flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    MFA status
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {mfaStatusText}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge
                    variant={
                      mfaSetupInProgress || mfaDisableInProgress
                        ? "secondary"
                        : twoFactorEnabled
                          ? "default"
                          : "outline"
                    }
                    className="w-fit"
                  >
                    {mfaBadgeLabel}
                  </Badge>
                  <Switch
                    checked={mfaToggleChecked}
                    onCheckedChange={handleMfaToggleChange}
                    disabled={mfaBusy}
                  />
                </div>
              </div>

              {!twoFactorEnabled && mfaSetupRequested && !mfaSetup && (
                <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="mfa-password">Current password</Label>
                    <Input
                      id="mfa-password"
                      type="password"
                      value={mfaPassword}
                      onChange={(event) => setMfaPassword(event.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={handleStartMfaSetup}
                    disabled={mfaBusy}
                    className="w-full gap-2 lg:w-auto"
                  >
                    {mfaBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    Continue setup
                  </Button>
                </div>
              )}

              {!twoFactorEnabled && mfaSetup && (
                <div className="grid min-w-0 gap-4 xl:grid-cols-[auto_minmax(0,1fr)]">
                  <div className="mx-auto w-fit rounded-lg border bg-white p-3 xl:mx-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mfaSetup.qrCode}
                      alt="Authenticator QR code"
                      className="h-44 w-44 max-w-full"
                    />
                  </div>
                  <div className="min-w-0 space-y-3">
                    <div className="min-w-0 space-y-1.5">
                      <Label>Manual secret</Label>
                      <div className="min-w-0 break-all rounded-lg bg-muted p-3 text-sm">
                        {mfaSetup.secret}
                      </div>
                    </div>
                    <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <div className="min-w-0 space-y-1.5">
                        <Label htmlFor="mfa-verify-code">
                          Authenticator code
                        </Label>
                        <Input
                          id="mfa-verify-code"
                          value={mfaCode}
                          onChange={(event) => setMfaCode(event.target.value)}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                        />
                      </div>
                      <Button
                        type="button"
                        onClick={handleVerifyMfaSetup}
                        disabled={mfaBusy}
                        className="w-full gap-2 sm:w-auto"
                      >
                        {mfaBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Verify and enable
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {twoFactorEnabled && mfaDisableRequested && (
                <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="mfa-disable-password">
                      Current password
                    </Label>
                    <Input
                      id="mfa-disable-password"
                      type="password"
                      value={mfaDisablePassword}
                      onChange={(event) =>
                        setMfaDisablePassword(event.target.value)
                      }
                      autoComplete="current-password"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="mfa-disable-code">Authenticator code</Label>
                    <Input
                      id="mfa-disable-code"
                      value={mfaCode}
                      onChange={(event) => setMfaCode(event.target.value)}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDisableMfa}
                    disabled={mfaBusy}
                    className="w-full gap-2 text-destructive hover:text-destructive lg:w-auto"
                  >
                    {mfaBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <X className="h-4 w-4" />
                    )}
                    Confirm disable
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {t("security.title")}
              </CardTitle>
              <CardDescription>
                {t("security.activeSessions")}: {activeSessionsCount}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                {loadingSessions ? (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className="rounded-lg border bg-card p-4 h-[88px]"
                      >
                        <div className="flex items-start gap-3">
                          <Skeleton className="h-10 w-10 rounded-lg" />
                          <div className="space-y-2 flex-1">
                            <Skeleton className="h-4 w-40" />
                            <div className="flex gap-4">
                              <Skeleton className="h-3 w-24" />
                              <Skeleton className="h-3 w-24" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : mergedSessions.length > 0 ? (
                  <div className="max-h-[min(60vh,32rem)] space-y-3 overflow-y-auto pr-1">
                    {mergedSessions.map((sess: any) => {
                      const DeviceIcon = getDeviceIcon(sess.deviceType);
                      const isConfirming = revokeConfirmId === sess.groupId;
                      const isExpanded = expandedSessionGroups.has(
                        sess.groupId,
                      );
                      return (
                        <div
                          key={sess.groupId}
                          className={`relative rounded-lg border p-4 transition-colors ${
                            sess.isActive
                              ? "border-border bg-card"
                              : "border-dashed border-muted bg-muted/30 opacity-60"
                          }`}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="flex items-start gap-3">
                              <div
                                className={`flex h-10 w-10 items-center justify-center rounded-lg flex-shrink-0 ${
                                  sess.isActive ? "bg-primary/10" : "bg-muted"
                                }`}
                              >
                                <DeviceIcon
                                  className={`h-5 w-5 ${sess.isActive ? "text-primary" : "text-muted-foreground"}`}
                                />
                              </div>
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-sm font-semibold text-foreground">
                                    {sess.deviceType === "mobile"
                                      ? t("security.mobileDevice")
                                      : sess.deviceType === "tablet"
                                        ? t("security.tablet")
                                        : t("security.desktop")}
                                  </p>
                                  {sess.isCurrent && (
                                    <Badge
                                      variant="default"
                                      className="text-[10px] h-5 bg-green-500 hover:bg-green-600"
                                    >
                                      {t("security.currentSession")}
                                    </Badge>
                                  )}
                                  {sess.sessionCount > 1 && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] h-5"
                                    >
                                      {sess.sessionCount}{" "}
                                      {t("security.sessionsLabel")}
                                    </Badge>
                                  )}
                                  {sess.isExpired && (
                                    <Badge
                                      variant="destructive"
                                      className="text-[10px] h-5"
                                    >
                                      {t("security.expired")}
                                    </Badge>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-0.5 text-xs text-muted-foreground">
                                  <span className="flex items-center gap-1.5">
                                    <Chrome className="h-3 w-3 flex-shrink-0" />
                                    {sess.browser ||
                                      t("security.unknownBrowser")}{" "}
                                    - {sess.os || t("security.unknownOS")}
                                  </span>
                                  <span className="flex items-center gap-1.5">
                                    <Globe className="h-3 w-3 flex-shrink-0" />
                                    {sess.ipAddress || t("security.unknownIP")}
                                  </span>
                                  <span className="flex items-center gap-1.5">
                                    <Clock className="h-3 w-3 flex-shrink-0" />
                                    {t("security.lastActive")}:{" "}
                                    {formatRelativeTime(sess.lastSeen)}
                                  </span>
                                  <span className="flex items-center gap-1.5">
                                    <Calendar className="h-3 w-3 flex-shrink-0" />
                                    {t("security.sessionCreated")}:{" "}
                                    {new Date(
                                      sess.createdAt,
                                    ).toLocaleDateString()}
                                  </span>
                                </div>
                                {sess.sessionCount > 1 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      toggleSessionGroup(sess.groupId)
                                    }
                                    className="mt-2 h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="mr-1 h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="mr-1 h-3.5 w-3.5" />
                                    )}
                                    {isExpanded
                                      ? t("security.hideSessions", {
                                          count: sess.sessionCount,
                                        })
                                      : t("security.showSessions", {
                                          count: sess.sessionCount,
                                        })}
                                  </Button>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 sm:flex-shrink-0">
                              {isConfirming ? (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-destructive font-medium">
                                    {t("common.confirm")}?
                                  </span>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() =>
                                      handleRevokeSession(sess.revokeIds || [])
                                    }
                                    disabled={revokingSessionId === sess.id}
                                    className="h-7 text-xs"
                                  >
                                    {revokingSessionId === sess.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                    ) : (
                                      <Check className="h-3 w-3 mr-1" />
                                    )}
                                    {t("common.yes")}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setRevokeConfirmId(null)}
                                    className="h-7 text-xs"
                                  >
                                    {t("common.no")}
                                  </Button>
                                </div>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setRevokeConfirmId(sess.groupId)
                                  }
                                  disabled={
                                    !sess.isActive ||
                                    (sess.revokeIds || []).length === 0
                                  }
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                >
                                  <LogOut className="h-3.5 w-3.5 mr-1.5" />
                                  {t("security.revoke")}
                                </Button>
                              )}
                            </div>
                          </div>
                          {isExpanded && sess.sessionCount > 1 && (
                            <div className="mt-4 space-y-2 border-t pt-3">
                              {sess.sessions.map((item: any, index: number) => {
                                const ItemIcon = getDeviceIcon(item.deviceType);
                                return (
                                  <div
                                    key={item.id}
                                    className="flex flex-col gap-2 rounded-md bg-muted/40 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="flex min-w-0 items-start gap-2">
                                      <ItemIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" />
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="font-medium text-foreground">
                                            {t("security.sessionNumber", {
                                              number: index + 1,
                                            })}
                                          </span>
                                          {item.isCurrent && (
                                            <Badge
                                              variant="default"
                                              className="h-5 bg-green-500 text-[10px] hover:bg-green-600"
                                            >
                                              {t("security.currentSession")}
                                            </Badge>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                                          <span>
                                            {item.browser ||
                                              t("security.unknownBrowser")}{" "}
                                            -{" "}
                                            {item.os || t("security.unknownOS")}
                                          </span>
                                          <span>
                                            {t("security.lastActive")}:{" "}
                                            {formatRelativeTime(item.lastSeen)}
                                          </span>
                                          <span>
                                            {t("security.sessionCreated")}:{" "}
                                            {new Date(
                                              item.createdAt,
                                            ).toLocaleDateString()}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Monitor className="h-10 w-10 text-muted-foreground/50 mb-2" />
                    <p className="text-sm text-muted-foreground">
                      {t("security.noSessions")}
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  {revokeAllConfirm ? (
                    <div className="flex items-center gap-2 p-3 bg-destructive/5 border border-destructive/20 rounded-lg">
                      <AlertTriangle className="h-4 w-4 text-destructive flex-shrink-0" />
                      <span className="text-sm text-destructive">
                        {t("security.revokeAllConfirm")}
                      </span>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={handleRevokeAllSessions}
                        disabled={revokingAll}
                        className="ml-2"
                      >
                        {revokingAll && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        {t("common.confirm")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setRevokeAllConfirm(false)}
                      >
                        {t("common.cancel")}
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => setRevokeAllConfirm(true)}
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        disabled={
                          sessions.filter((s) => s.isActive).length <= 1
                        }
                      >
                        <LogOut className="h-4 w-4 mr-2" />
                        {t("security.revokeAll")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => loadSessions()}
                        disabled={loadingSessions}
                      >
                        <RefreshCw
                          className={`h-4 w-4 mr-1.5 ${loadingSessions ? "animate-spin" : ""}`}
                        />
                        {t("common.refresh")}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <h3 className="text-sm font-medium">
                  {t("security.dataPrivacy")}
                </h3>
                <div className="space-y-3">
                  <Button
                    variant="outline"
                    onClick={handleExportData}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    {t("security.exportData")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity" className="space-y-6">
          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-2">
                  {t("activity.title")}
                </CardTitle>
                {activityTotal > 0 && (
                  <CardDescription>
                    {activityTotal} {t("activity.activities")}
                  </CardDescription>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => loadActivities(activityPage, activityPageSize)}
                disabled={loadingActivities}
                className="w-fit gap-2"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingActivities ? "animate-spin" : ""}`}
                />
                {t("common.refresh")}
              </Button>
            </CardHeader>
            <CardContent>
              {loadingActivities ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="rounded-lg border bg-card p-4 h-[72px]"
                    >
                      <div className="flex items-start gap-3">
                        <Skeleton className="h-10 w-10 rounded-lg" />
                        <div className="space-y-2 flex-1">
                          <Skeleton className="h-4 w-48" />
                          <Skeleton className="h-3 w-32" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : activities.length > 0 ? (
                <div className="space-y-3">
                  {activities.map((activity) => {
                    const parsedMetadata: any = parseActivityMetadata(
                      activity.metadata,
                    );
                    const { browser, os } = parseUserAgent(activity.userAgent);
                    const ActivityIcon = getActivityIcon(activity.action);
                    const createdAt = new Date(activity.createdAt);
                    const fields = Array.isArray(parsedMetadata.fields)
                      ? parsedMetadata.fields
                      : [];

                    return (
                      <div
                        key={activity.id}
                        className="rounded-lg border bg-card p-4 transition-colors hover:bg-accent/40"
                      >
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex min-w-0 gap-3">
                            <div
                              className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ring-1 ${getActivityToneClassName(activity.action)}`}
                            >
                              <ActivityIcon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-medium leading-tight text-foreground">
                                    {formatActivityLabel(activity.action)}
                                  </p>
                                  {activity.resource && (
                                    <Badge
                                      variant="outline"
                                      className="font-normal"
                                    >
                                      {formatActivityLabel(activity.resource)}
                                    </Badge>
                                  )}
                                </div>
                                {activity.resourceId && (
                                  <p className="truncate font-mono text-xs text-muted-foreground">
                                    {t("activity.table.id")}:{" "}
                                    {activity.resourceId}
                                  </p>
                                )}
                              </div>

                              {fields.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs text-muted-foreground">
                                    {t("activity.table.fields")}:
                                  </span>
                                  {fields.map((field: string) => (
                                    <Badge
                                      key={field}
                                      variant="secondary"
                                      className="h-5 rounded-sm px-1.5 text-[10px] font-normal"
                                    >
                                      {formatActivityLabel(field)}
                                    </Badge>
                                  ))}
                                </div>
                              )}

                              <div className="grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <Chrome className="h-3.5 w-3.5 flex-shrink-0" />
                                  <span className="truncate">
                                    {browser} on {os}
                                  </span>
                                </span>
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <Globe className="h-3.5 w-3.5 flex-shrink-0" />
                                  <span className="truncate">
                                    {activity.ipAddress ||
                                      t("security.unknownIP")}
                                  </span>
                                </span>
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 flex-shrink-0" />
                                  <span className="truncate">
                                    {formatRelativeTime(activity.createdAt)}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground sm:justify-end">
                            <Calendar className="h-3.5 w-3.5" />
                            <span title={createdAt.toLocaleString()}>
                              {createdAt.toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Activity className="h-10 w-10 text-muted-foreground/50 mb-3" />
                  <p className="text-sm text-muted-foreground">
                    {t("activity.noActivity")}
                  </p>
                </div>
              )}
            </CardContent>
            {activityTotalPages > 0 && (
              <Pagination
                currentPage={activityPage}
                totalPages={activityTotalPages}
                onPageChange={handleActivityPageChange}
                totalCount={activityTotal}
                pageSize={activityPageSize}
                onPageSizeChange={handleActivityPageSizeChange}
                availablePageSizes={[10, 25, 50, 100]}
                recordName={t("activity.activities")}
              />
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </PageLayout>
  );
}
