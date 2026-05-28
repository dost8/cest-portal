"use client";

import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Link as LinkIcon,
  Loader2,
  Mail,
  Megaphone,
  RadioTower,
  Send,
  Trash2,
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
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { ScrollArea } from "@/components/ui/scroll-area";
import { EmptyState } from "@/components/ui/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import {
  translateAnnouncementChannel,
  translateAnnouncementStatus,
  translateDeliveryStatus,
} from "@/lib/announcement-i18n";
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

interface AnnouncementWorkspaceProps {
  announcements: Announcement[];
  canManage: boolean;
  tableReady: boolean;
}

const CHANNEL_OPTIONS = [
  { key: "IN_APP", labelKey: "announcements.channel.inApp", icon: BellRing },
  { key: "EMAIL", labelKey: "announcements.channel.email", icon: Mail },
];

export function AnnouncementWorkspace({
  announcements: initialAnnouncements,
  canManage,
  tableReady,
}: AnnouncementWorkspaceProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [channels, setChannels] = useState<string[]>(["IN_APP"]);
  const [status, setStatus] = useState<string>("PUBLISHED");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [historyFilter, setHistoryFilter] = useState<string>("ALL");
  const [historyPage, setHistoryPage] = useState(1);
  const historyPageSize = 6;

  const latestAnnouncement = announcements[0] ?? null;
  const allChannelsUsed = Array.from(
    new Set(announcements.flatMap((announcement) => announcement.channels)),
  );
  const filteredAnnouncements =
    historyFilter === "ALL"
      ? announcements
      : announcements.filter(
          (announcement) => announcement.status === historyFilter,
        );
  const totalHistoryPages = Math.max(
    1,
    Math.ceil(filteredAnnouncements.length / historyPageSize),
  );
  const paginatedAnnouncements = filteredAnnouncements.slice(
    (historyPage - 1) * historyPageSize,
    historyPage * historyPageSize,
  );

  const getDeliveryBadgeVariant = (
    statusValue: string,
  ): "default" | "secondary" | "outline" => {
    if (statusValue === "sent" || statusValue === "delivered") return "default";
    if (statusValue === "partial") return "secondary";
    return "outline";
  };

  useEffect(() => {
    setHistoryPage(1);
  }, [historyFilter]);

  useEffect(() => {
    if (historyPage > totalHistoryPages) {
      setHistoryPage(totalHistoryPages);
    }
  }, [historyPage, totalHistoryPages]);

  const reset = () => {
    setTitle("");
    setContent("");
    setChannels(["IN_APP"]);
    setStatus("PUBLISHED");
    setAttachment(null);
    setRemoveAttachment(false);
    setEditingId(null);
  };

  const handleToggleChannel = (channel: string, checked: boolean) => {
    setChannels((prev) => {
      if (checked) return Array.from(new Set([...prev, channel]));
      const next = prev.filter((value) => value !== channel);
      return next.length > 0 ? next : ["IN_APP"];
    });
  };

  const startEdit = (announcement: Announcement) => {
    setEditingId(announcement.id);
    setTitle(announcement.title);
    setContent(announcement.content);
    setChannels(
      announcement.channels.length > 0 ? announcement.channels : ["IN_APP"],
    );
    setStatus(announcement.status || "PUBLISHED");
    setAttachment(null);
    setRemoveAttachment(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleArchive = async (announcement: Announcement) => {
    setSubmitting(true);
    try {
      const response = await fetch("/api/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: announcement.id,
          title: announcement.title,
          content: announcement.content,
          channels: announcement.channels,
          status: "ARCHIVED",
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: t("announcements.toast.archiveFailed"),
          description:
            payload.message ||
            t("announcements.toast.archiveFailedDescription"),
          variant: "destructive",
        });
        return;
      }
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === announcement.id ? { ...item, status: "ARCHIVED" } : item,
        ),
      );
      toast({ title: t("announcements.toast.archived") });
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
      if (editingId === deleteTarget.id) reset();
      toast({ title: t("announcements.toast.deleted") });
    } finally {
      setSubmitting(false);
      setDeleteTarget(null);
    }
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
          title: t("announcements.toast.failed"),
          description:
            payload.message ||
            t("announcements.toast.publishFailedDescription"),
          variant: "destructive",
        });
        return;
      }

      if (payload.announcement) {
        const nextAnnouncement = {
          ...payload.announcement,
          delivery: payload.announcement.delivery || payload.delivery || [],
        };
        setAnnouncements((prev) => {
          if (editingId) {
            return prev.map((item) =>
              item.id === editingId ? nextAnnouncement : item,
            );
          }
          return [nextAnnouncement, ...prev].slice(0, 30);
        });
      }

      toast({
        title: editingId
          ? t("announcements.toast.updated")
          : t("announcements.toast.posted"),
        description: editingId
          ? t("announcements.toast.updatedDescription")
          : t("announcements.toast.postedDescription"),
      });
      reset();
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
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t("announcements.kpi.total")}</CardDescription>
            <CardTitle className="text-2xl">{announcements.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {t("announcements.workspace.totalDescription")}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {t("announcements.workspace.latestPost")}
            </CardDescription>
            <CardTitle className="text-base">
              {latestAnnouncement
                ? formatDistanceToNow(new Date(latestAnnouncement.createdAt), {
                    addSuffix: true,
                  })
                : t("announcements.workspace.noPostsYet")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {latestAnnouncement?.title ||
              t("announcements.workspace.newestMemo")}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {t("announcements.workspace.deliveryChannelsUsed")}
            </CardDescription>
            <CardTitle className="text-base">
              {t("announcements.workspace.activeCount", {
                count: allChannelsUsed.length || 0,
              })}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 flex flex-wrap gap-2">
            {allChannelsUsed.length > 0 ? (
              allChannelsUsed.map((channel) => (
                <Badge key={channel} variant="outline">
                  {translateAnnouncementChannel(channel, t)}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                {t("announcements.workspace.noChannelUsage")}
              </span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {t("announcements.workspace.publishingAccess")}
            </CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <RadioTower className="h-4 w-4 text-primary" />
              {canManage
                ? t("announcements.workspace.supervisorAdmin")
                : t("announcements.workspace.viewer")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground">
            {canManage
              ? t("announcements.workspace.canPublish")
              : t("announcements.workspace.viewOnlyDescription")}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-primary" />
              {editingId
                ? t("announcements.editTitle")
                : t("announcements.createTitle")}
            </CardTitle>
            <CardDescription>
              {t("announcements.workspace.formDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!tableReady && (
              <Alert variant="destructive">
                <Megaphone className="h-4 w-4" />
                <AlertTitle>{t("announcements.tableNotReady")}</AlertTitle>
                <AlertDescription>
                  {t("announcements.tableNotReadyDescription")}
                </AlertDescription>
              </Alert>
            )}

            {!canManage ? (
              <EmptyState
                title={t("announcements.workspace.viewOnlyAccess")}
                description={t("announcements.workspace.onlyManagers")}
              />
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="workspace-announcement-title">
                    {t("announcements.field.title")}
                  </Label>
                  <Input
                    id="workspace-announcement-title"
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
                    rows={10}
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
                  <p className="text-xs text-muted-foreground">
                    {t("announcements.publishedOnlyHelp")}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="workspace-announcement-attachment">
                    {t("announcements.field.memoFile")}
                  </Label>
                  <FileUploadField
                    id="workspace-announcement-attachment"
                    accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
                    onChange={(event) =>
                      setAttachment(event.target.files?.[0] ?? null)
                    }
                    onClear={() => setAttachment(null)}
                    selectedFiles={attachment ? [attachment] : []}
                    description={t(
                      "announcements.workspace.attachmentDescription",
                    )}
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
                  <p className="text-xs text-muted-foreground">
                    {t("announcements.supportedFileHelp")}
                  </p>
                </div>

                <div className="flex justify-end gap-2">
                  {editingId && (
                    <Button
                      variant="outline"
                      onClick={reset}
                      disabled={submitting}
                    >
                      {t("announcements.cancelEdit")}
                    </Button>
                  )}
                  <Button
                    onClick={handleSubmit}
                    disabled={
                      !tableReady ||
                      submitting ||
                      !title.trim() ||
                      !content.trim()
                    }
                  >
                    {submitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-4 w-4" />
                    )}
                    {editingId
                      ? t("announcements.saveChanges")
                      : t("announcements.createTitle")}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("announcements.historyTitle")}</CardTitle>
            <CardDescription>
              {t("announcements.historyDescription")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap gap-2">
              {["ALL", "DRAFT", "PUBLISHED", "ARCHIVED"].map((filter) => (
                <Button
                  key={filter}
                  size="sm"
                  variant={historyFilter === filter ? "default" : "outline"}
                  onClick={() => setHistoryFilter(filter)}
                >
                  {filter === "ALL"
                    ? t("common.all")
                    : translateAnnouncementStatus(filter, t)}
                </Button>
              ))}
            </div>
            <ScrollArea className="h-[42rem] pr-3">
              <div className="space-y-3">
                {filteredAnnouncements.length === 0 ? (
                  <EmptyState
                    title={t("announcements.emptyNewTitle")}
                    description={
                      historyFilter === "ALL"
                        ? t("announcements.emptyNewPostDescription")
                        : t("announcements.emptyStatusDescription", {
                            status: translateAnnouncementStatus(
                              historyFilter,
                              t,
                            ).toLowerCase(),
                          })
                    }
                  />
                ) : (
                  paginatedAnnouncements.map((announcement) => (
                    <div
                      key={announcement.id}
                      className="rounded-lg border p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold">
                              {announcement.title}
                            </p>
                            {announcement === announcements[0] && (
                              <Badge variant="secondary">
                                {t("announcements.latest")}
                              </Badge>
                            )}
                            <Badge
                              variant={
                                announcement.status === "PUBLISHED"
                                  ? "default"
                                  : announcement.status === "ARCHIVED"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {translateAnnouncementStatus(
                                announcement.status,
                                t,
                              )}
                            </Badge>
                          </div>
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
                        className="prose prose-sm mt-3 max-w-none text-sm"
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
                        {announcement.delivery.map((delivery) => (
                          <Badge
                            key={`${announcement.id}-${delivery.channel}-delivery`}
                            variant={getDeliveryBadgeVariant(delivery.status)}
                          >
                            {translateAnnouncementChannel(delivery.channel, t)}:{" "}
                            {translateDeliveryStatus(delivery.status, t)}
                          </Badge>
                        ))}
                      </div>
                      {announcement.attachmentUrl && (
                        <a
                          href={announcement.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex items-center gap-2 text-sm text-primary hover:underline"
                        >
                          <LinkIcon className="h-4 w-4" />
                          {announcement.attachmentName ||
                            t("announcements.openAttachment")}
                        </a>
                      )}
                      {canManage && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => startEdit(announcement)}
                            disabled={submitting}
                          >
                            <Edit3 className="mr-2 h-4 w-4" />
                            {t("common.edit")}
                          </Button>
                          {announcement.status !== "ARCHIVED" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleArchive(announcement)}
                              disabled={submitting}
                            >
                              {t("announcements.archive")}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setDeleteTarget(announcement)}
                            disabled={submitting}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            {t("common.delete")}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
            {filteredAnnouncements.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {t("common.showing")}{" "}
                  {(historyPage - 1) * historyPageSize + 1} -{" "}
                  {Math.min(
                    historyPage * historyPageSize,
                    filteredAnnouncements.length,
                  )}{" "}
                  {t("common.of")} {filteredAnnouncements.length}{" "}
                  {t("announcements.recordName")}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setHistoryPage((page) => Math.max(1, page - 1))
                    }
                    disabled={historyPage === 1}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    {t("common.previous")}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t("announcements.pageOf", {
                      page: historyPage,
                      total: totalHistoryPages,
                    })}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setHistoryPage((page) =>
                        Math.min(totalHistoryPages, page + 1),
                      )
                    }
                    disabled={historyPage === totalHistoryPages}
                  >
                    {t("common.next")}
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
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
    </div>
  );
}
