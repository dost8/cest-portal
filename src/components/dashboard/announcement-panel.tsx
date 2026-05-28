"use client";

import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { useRouter } from "next/navigation";
import {
  BellRing,
  FileText,
  Link as LinkIcon,
  Loader2,
  Mail,
  Megaphone,
  MessageSquareText,
  Send,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileUploadField } from "@/components/ui/file-upload-field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import type { AnnouncementDeliveryConfigStatus } from "@/lib/announcement-delivery-config";
import { translateAnnouncementChannel } from "@/lib/announcement-i18n";

interface Announcement {
  id: string;
  title: string;
  content: string;
  attachmentName: string | null;
  attachmentUrl: string | null;
  channels: string[];
  createdByName: string;
  createdAt: string;
}

interface AnnouncementPanelProps {
  announcements: Announcement[];
  canManage: boolean;
  className?: string;
  sticky?: boolean;
  mode?: "full" | "banner";
  deliveryConfig?: AnnouncementDeliveryConfigStatus | null;
}

const CHANNEL_OPTIONS = [
  { key: "IN_APP", labelKey: "announcements.channel.inApp", icon: BellRing },
  { key: "EMAIL", labelKey: "announcements.channel.email", icon: Mail },
];

function AnnouncementComposer({
  open,
  onOpenChange,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: {
    title: string;
    content: string;
    channels: string[];
    attachment: File | null;
  }) => Promise<void>;
  submitting: boolean;
}) {
  const isMobile = useMediaQuery("(max-width: 767px)");
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [channels, setChannels] = useState<string[]>(["IN_APP"]);
  const [attachment, setAttachment] = useState<File | null>(null);

  const reset = () => {
    setTitle("");
    setContent("");
    setChannels(["IN_APP"]);
    setAttachment(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) reset();
  };

  const handleToggleChannel = (channel: string, checked: boolean) => {
    setChannels((prev) => {
      if (checked) return Array.from(new Set([...prev, channel]));
      const next = prev.filter((value) => value !== channel);
      return next.length > 0 ? next : ["IN_APP"];
    });
  };

  const handleSubmit = async () => {
    await onSubmit({ title, content, channels, attachment });
    reset();
  };

  const body = (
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
                    handleToggleChannel(option.key, value === true)
                  }
                />
                <Icon className="h-4 w-4 text-muted-foreground" />
                <span>{t(option.labelKey)}</span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("announcements.deliveryHelp")}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="announcement-attachment">
          {t("announcements.field.memoFile")}
        </Label>
        <FileUploadField
          id="announcement-attachment"
          accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
          onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
          onClear={() => setAttachment(null)}
          selectedFiles={attachment ? [attachment] : []}
          description={t("announcements.panel.attachmentDescription")}
        />
        <p className="text-xs text-muted-foreground">
          {t("announcements.supportedFileHelp")}
        </p>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent side="bottom" className="h-[90vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t("announcements.postTitle")}</SheetTitle>
            <SheetDescription>
              {t("announcements.postDescription")}
            </SheetDescription>
          </SheetHeader>
          <div className="py-4">{body}</div>
          <SheetFooter>
            <Button
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting || !title.trim() || !content.trim()}
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {t("announcements.publish")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("announcements.postTitle")}</DialogTitle>
          <DialogDescription>
            {t("announcements.postDescription")}
          </DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting || !title.trim() || !content.trim()}
          >
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            {t("announcements.publish")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AnnouncementPanel({
  announcements,
  canManage,
  className,
  sticky = true,
  mode = "full",
  deliveryConfig = null,
}: AnnouncementPanelProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const latestAnnouncement = announcements[0];

  const summaryBadges = useMemo(
    () =>
      latestAnnouncement?.channels?.length ? latestAnnouncement.channels : [],
    [latestAnnouncement],
  );

  const handleSubmit = async ({
    title,
    content,
    channels,
    attachment,
  }: {
    title: string;
    content: string;
    channels: string[];
    attachment: File | null;
  }) => {
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("content", content);
      formData.append("channels", JSON.stringify(channels));
      if (attachment) {
        formData.append("attachment", attachment);
      }

      const response = await fetch("/api/announcements", {
        method: "POST",
        body: formData,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: t("announcements.toast.failed"),
          description:
            payload.message ||
            t("announcements.toast.publishFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: t("announcements.toast.posted"),
        description: t("announcements.toast.panelPostedDescription"),
      });

      setOpen(false);
      router.refresh();
    } catch {
      toast({
        title: t("announcements.toast.failed"),
        description: t("announcements.toast.publishFailedDescription"),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {mode === "banner" ? (
        <Card className={cn("h-fit", className)}>
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-lg">
                  {t("nav.announcements")}
                </CardTitle>
                <CardDescription>
                  {t("announcements.panel.latestMemo")}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/announcements")}
                >
                  {t("announcements.viewAll")}
                </Button>
                {canManage && (
                  <Button size="sm" onClick={() => setOpen(true)}>
                    {t("announcements.post")}
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {canManage && deliveryConfig && !deliveryConfig.emailReady && (
              <Alert className="mb-4">
                <Megaphone className="h-4 w-4" />
                <AlertTitle>{t("announcements.deliveryAttention")}</AlertTitle>
                <AlertDescription>
                  {deliveryConfig.emailMessage ||
                    t("announcements.emailNotReady")}
                </AlertDescription>
              </Alert>
            )}

            {latestAnnouncement ? (
              <div className="rounded-xl border bg-muted/30 p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">
                        {latestAnnouncement.title}
                      </h3>
                      <Badge variant="secondary">
                        {t("announcements.latest")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("announcements.postedByUser", {
                        name: latestAnnouncement.createdByName,
                      })}{" "}
                      {formatDistanceToNow(
                        new Date(latestAnnouncement.createdAt),
                        { addSuffix: true },
                      )}
                    </p>
                    <div
                      className="prose prose-sm mt-3 max-w-none text-sm"
                      dangerouslySetInnerHTML={{
                        __html: latestAnnouncement.content,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 md:max-w-[12rem] md:justify-end">
                    {summaryBadges.map((channel) => (
                      <Badge key={channel} variant="outline">
                        {translateAnnouncementChannel(channel, t)}
                      </Badge>
                    ))}
                  </div>
                </div>
                {latestAnnouncement.attachmentUrl && (
                  <a
                    href={latestAnnouncement.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                  >
                    <LinkIcon className="h-4 w-4" />
                    {latestAnnouncement.attachmentName ||
                      t("announcements.openMemoAttachment")}
                  </a>
                )}
              </div>
            ) : (
              <EmptyState
                title={t("announcements.emptyNewTitle")}
                description={t("announcements.panel.emptyDescription")}
              />
            )}
          </CardContent>
        </Card>
      ) : (
        <Card
          className={cn(sticky && "xl:sticky xl:top-4", "h-fit", className)}
        >
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="text-lg">
                  {t("nav.announcements")}
                </CardTitle>
                <CardDescription>
                  {t("announcements.panel.fullDescription")}
                </CardDescription>
              </div>
              {canManage && (
                <Button size="sm" onClick={() => setOpen(true)}>
                  {t("announcements.post")}
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage && deliveryConfig && !deliveryConfig.emailReady && (
              <Alert>
                <Megaphone className="h-4 w-4" />
                <AlertTitle>{t("announcements.deliveryAttention")}</AlertTitle>
                <AlertDescription>
                  {deliveryConfig.emailMessage ||
                    t("announcements.emailNotReady")}
                </AlertDescription>
              </Alert>
            )}

            {latestAnnouncement ? (
              <div className="rounded-xl border bg-muted/30 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold leading-5">
                      {latestAnnouncement.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("announcements.postedByUser", {
                        name: latestAnnouncement.createdByName,
                      })}{" "}
                      {formatDistanceToNow(
                        new Date(latestAnnouncement.createdAt),
                        { addSuffix: true },
                      )}
                    </p>
                  </div>
                  <Badge variant="secondary">{t("announcements.latest")}</Badge>
                </div>
                <div
                  className="prose prose-sm mt-3 max-w-none text-sm"
                  dangerouslySetInnerHTML={{
                    __html: latestAnnouncement.content,
                  }}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {summaryBadges.map((channel) => (
                    <Badge key={channel} variant="outline">
                      {translateAnnouncementChannel(channel, t)}
                    </Badge>
                  ))}
                </div>
                {latestAnnouncement.attachmentUrl && (
                  <a
                    href={latestAnnouncement.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                  >
                    <LinkIcon className="h-4 w-4" />
                    {latestAnnouncement.attachmentName ||
                      t("announcements.openMemoAttachment")}
                  </a>
                )}
              </div>
            ) : (
              <EmptyState
                title={t("announcements.emptyNewTitle")}
                description={t("announcements.panel.emptyDescription")}
              />
            )}

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MessageSquareText className="h-4 w-4 text-muted-foreground" />
                {t("announcements.historyTitle")}
              </div>
              <ScrollArea className="h-[20rem] pr-3">
                <div className="space-y-3">
                  {announcements.map((announcement) => (
                    <div
                      key={announcement.id}
                      className="rounded-lg border p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {announcement.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {announcement.createdByName} |{" "}
                            {formatDistanceToNow(
                              new Date(announcement.createdAt),
                              { addSuffix: true },
                            )}
                          </p>
                        </div>
                        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      </div>
                      <div
                        className="prose prose-sm mt-2 max-w-none text-sm"
                        dangerouslySetInnerHTML={{
                          __html: announcement.content,
                        }}
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        {announcement.channels.map((channel) => (
                          <Badge
                            key={`${announcement.id}-${channel}`}
                            variant="outline"
                          >
                            {translateAnnouncementChannel(channel, t)}
                          </Badge>
                        ))}
                      </div>
                      {announcement.attachmentUrl && (
                        <a
                          href={announcement.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-2 text-xs text-primary hover:underline"
                        >
                          <LinkIcon className="h-3.5 w-3.5" />
                          {announcement.attachmentName ||
                            t("announcements.openAttachment")}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </CardContent>
        </Card>
      )}

      {canManage && (
        <AnnouncementComposer
          open={open}
          onOpenChange={setOpen}
          onSubmit={handleSubmit}
          submitting={submitting}
        />
      )}
    </>
  );
}
