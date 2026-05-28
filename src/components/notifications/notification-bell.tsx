"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { formatDistanceToNow } from "date-fns";
import { Bell, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { usePermissions } from "@/hooks/use-permissions";
import { useToast } from "@/hooks/use-toast";
import { Permissions } from "@/config/permissions";
import { useTranslation } from "@/hooks/use-translation";
import { logger } from "@/lib/logger";

type NotificationItem = {
  id: string;
  projectId: string;
  triggerType: string;
  channel: string;
  recipient: string;
  sentAt: string;
  status: string;
  errorMsg: string | null;
  retriedAt: string | null;
  retryCount: number;
  project: {
    cestCode: string;
    title: string;
    province: string;
  } | null;
};

const MAX_ITEMS = 8;

function formatTriggerType(triggerType: string) {
  return triggerType.replace(/_/g, " ").toLowerCase();
}

function isInAppNotification(item: NotificationItem) {
  return (
    item?.id &&
    item.status !== "deleted" &&
    (item.channel === "IN_APP" ||
      item.recipient.toUpperCase().includes("IN_APP"))
  );
}

function getLatestSentAt(items: NotificationItem[]) {
  return items.reduce<string | null>((latest, item) => {
    if (!item.sentAt || Number.isNaN(new Date(item.sentAt).getTime()))
      return latest;
    if (
      !latest ||
      new Date(item.sentAt).getTime() > new Date(latest).getTime()
    ) {
      return item.sentAt;
    }
    return latest;
  }, null);
}

export function NotificationBell() {
  const { data: session } = useSession();
  const { can } = usePermissions();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const hasPermission = can(Permissions.PROJECT_NOTIFICATIONS_VIEW);
  const seenAtRef = useRef<string | null>(null);
  const openRef = useRef(false);

  useEffect(() => {
    seenAtRef.current = seenAt;
  }, [seenAt]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const markSeenUpTo = useCallback(async (nextSeenAt: string | null) => {
    if (!nextSeenAt || Number.isNaN(new Date(nextSeenAt).getTime())) return;

    const currentSeenAt = seenAtRef.current;
    if (
      currentSeenAt &&
      new Date(currentSeenAt).getTime() >= new Date(nextSeenAt).getTime()
    ) {
      return;
    }

    seenAtRef.current = nextSeenAt;
    setSeenAt(nextSeenAt);

    try {
      const res = await fetch("/api/notifications/seen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seenAt: nextSeenAt }),
      });

      if (res.ok) {
        const data = await res.json();
        if (typeof data.seenAt === "string") {
          seenAtRef.current = data.seenAt;
          setSeenAt(data.seenAt);
        }
      }
    } catch (error) {
      logger.warn("Failed to save notification bell seen state:", error);
    }
  }, []);

  useEffect(() => {
    if (!hasPermission) return;

    let cancelled = false;

    const loadNotifications = async () => {
      try {
        const seenRes = await fetch("/api/notifications/seen", {
          cache: "no-store",
        });
        let loadedSeenAt: string | null = null;

        if (seenRes.ok) {
          const seenData = await seenRes.json();
          loadedSeenAt =
            typeof seenData.seenAt === "string" &&
            !Number.isNaN(new Date(seenData.seenAt).getTime())
              ? seenData.seenAt
              : null;
          seenAtRef.current = loadedSeenAt;
          setSeenAt(loadedSeenAt);
        }

        const params = new URLSearchParams({
          page: "1",
          pageSize: "50",
          audience: "inApp",
          sort: "sentAt",
          order: "desc",
          includeStats: "false",
        });
        const res = await fetch(`/api/notifications?${params.toString()}`, {
          cache: "no-store",
        });

        if (res.status === 401 || res.status === 403) {
          if (!cancelled) {
            setNotifications([]);
          }
          return;
        }

        if (!res.ok) {
          throw new Error(
            `Failed to load in-app notifications (${res.status})`,
          );
        }

        const data = await res.json();
        const items = Array.isArray(data.notifications)
          ? data.notifications.filter((item: NotificationItem) =>
              isInAppNotification(item),
            )
          : [];

        if (cancelled) return;

        setNotifications(items.slice(0, MAX_ITEMS));

        if (!loadedSeenAt) {
          await markSeenUpTo(getLatestSentAt(items));
        }
      } catch (error) {
        logger.warn("Failed to load notification bell items:", error);
      } finally {
        if (!cancelled) {
          setIsLoaded(true);
        }
      }
    };

    void loadNotifications();

    return () => {
      cancelled = true;
    };
  }, [hasPermission, markSeenUpTo, session?.user?.id]);

  useEffect(() => {
    if (!hasPermission) return;

    const eventSource = new EventSource("/api/notifications/live");

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload?.type !== "notifications" || !Array.isArray(payload.data))
          return;

        const incoming = payload.data.filter((item: NotificationItem) =>
          isInAppNotification(item),
        );

        if (incoming.length === 0) return;

        setNotifications((prev) => {
          const merged = [...incoming, ...prev].filter(
            (item, index, list) =>
              list.findIndex((entry) => entry.id === item.id) === index,
          );
          return merged
            .sort(
              (left, right) =>
                new Date(right.sentAt).getTime() -
                new Date(left.sentAt).getTime(),
            )
            .slice(0, MAX_ITEMS);
        });

        if (openRef.current) {
          void markSeenUpTo(getLatestSentAt(incoming));
          return;
        }

        toast({
          title: t("notif.newNotification"),
          description:
            incoming.length === 1
              ? (incoming[0].project?.title ?? t("notif.newInApp"))
              : t("notif.newInAppCount", { count: incoming.length }),
        });
      } catch (error) {
        logger.error("Failed to process notification bell event:", error);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [hasPermission, markSeenUpTo, t, toast]);

  useEffect(() => {
    if (!open) return;

    void markSeenUpTo(getLatestSentAt(notifications));
  }, [markSeenUpTo, open, notifications]);

  const unreadCount = useMemo(
    () =>
      notifications.filter((item) => {
        if (!seenAt) return false;
        return new Date(item.sentAt).getTime() > new Date(seenAt).getTime();
      }).length,
    [notifications, seenAt],
  );

  if (!hasPermission) {
    return null;
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-8 w-8 overflow-visible text-foreground/70 hover:bg-primary/10 hover:text-primary sm:h-9 sm:w-9"
          aria-label={t("nav.notifications")}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <Badge className="pointer-events-none absolute -right-1 -top-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground shadow-sm">
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-1rem))] p-0"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{t("nav.notifications")}</p>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0
                ? t("notif.unread", { count: unreadCount })
                : t("notif.allCaughtUp")}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="h-8 px-2 text-xs"
          >
            <Link href="/notifications">
              {t("notif.viewAll")}
              <ExternalLink className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        <ScrollArea className="max-h-96">
          <div className="divide-y">
            {notifications.length === 0 && isLoaded && (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                {t("notif.noNotifications")}
              </div>
            )}

            {!isLoaded && notifications.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                {t("notif.loading")}
              </div>
            )}

            {notifications.map((notification) => {
              const title =
                notification.project?.title?.replace(/<[^>]*>/g, "") ||
                t("notif.projectUpdate");
              const code =
                notification.project?.cestCode || t("notif.noCestCode");
              const isUnread = Boolean(
                seenAt &&
                  new Date(notification.sentAt).getTime() >
                    new Date(seenAt).getTime(),
              );

              return (
                <Link
                  key={notification.id}
                  href={
                    notification.projectId
                      ? `/projects/${notification.projectId}`
                      : "/notifications"
                  }
                  className="block px-4 py-3 transition-colors hover:bg-muted/60"
                  onClick={() => setOpen(false)}
                >
                  <div className="flex gap-3">
                    <div className="pt-1">
                      <span
                        className={`block h-2.5 w-2.5 rounded-full ${
                          isUnread ? "bg-primary" : "bg-muted-foreground/30"
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="truncate text-sm font-medium">{code}</p>
                        <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                          {formatDistanceToNow(new Date(notification.sentAt), {
                            addSuffix: true,
                          })}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-sm text-foreground/90">
                        {title}
                      </p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {formatTriggerType(notification.triggerType)}
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
