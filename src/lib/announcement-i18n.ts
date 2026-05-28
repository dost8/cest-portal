type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export function translateAnnouncementStatus(
  status: string | null | undefined,
  t: Translate,
) {
  if (!status) return t("common.status");

  const key = status.toLowerCase();
  if (key === "published" || key === "draft" || key === "archived") {
    return t(`announcements.status.${key}`);
  }
  return status;
}

export function translateAnnouncementChannel(
  channel: string | null | undefined,
  t: Translate,
) {
  if (channel === "EMAIL") return t("announcements.channel.email");
  if (channel === "IN_APP") return t("announcements.channel.inApp");
  return channel || t("announcements.channel.unknown");
}

export function translateDeliveryStatus(
  status: string | null | undefined,
  t: Translate,
) {
  if (!status) return t("announcements.deliveryStatus.unknown");

  const key = status.toLowerCase();
  if (
    ["sent", "delivered", "partial", "pending", "failed", "queued"].includes(
      key,
    )
  ) {
    return t(`announcements.deliveryStatus.${key}`);
  }
  return status;
}
