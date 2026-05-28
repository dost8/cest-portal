/** [documentNo] Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { TrackerDetailClient } from "@/components/tracker/tracker-detail-client";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

export const metadata = {
  title: "Tracker Details",
};

export default async function TrackerDetailPage({
  params,
}: {
  params: Promise<{ documentNo: string }>;
}) {
  const { documentNo: rawDocumentNo } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  if (!hasPermission(session.user as any, Permissions.TRACKER_VIEW)) {
    redirect("/403");
  }

  const documentNo = decodeURIComponent(rawDocumentNo);

  return <TrackerDetailClient documentNo={documentNo} />;
}
