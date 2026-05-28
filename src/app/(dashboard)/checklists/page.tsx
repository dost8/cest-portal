import { redirect } from "next/navigation";
import { Permissions } from "@/config/permissions";
import { ChecklistWorkspaceClient } from "@/components/checklists/checklist-workspace-client";
import { auth } from "@/lib/auth";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import { getChecklistWorkspacePageData } from "@/lib/checklist-workspace-data";
import {
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  resolveGiaRpmoEvaluationSignatories,
} from "@/lib/gia-rpmo-evaluation-form";
import { hasPermission } from "@/lib/rbac";
import { getSystemSettingValues } from "@/lib/system-settings";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Checklists",
};

const canViewChecklistWorkspace = (user: any) =>
  [
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
  ].some((permission) => hasPermission(user, permission));

export default async function ChecklistsPage() {
  const session = await auth();
  if (!session) redirect("/login");

  const user = session.user as any;
  if (!canViewChecklistWorkspace(user)) {
    redirect("/403");
  }

  const [projectRequirementSections, signatoryValues] = await Promise.all([
    getProjectRequirementSections(),
    getSystemSettingValues([...GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS]),
  ]);
  const giaEvaluationSignatories =
    resolveGiaRpmoEvaluationSignatories(signatoryValues);
  const checklistData = await getChecklistWorkspacePageData({
    user,
    projectRequirementSections,
    giaEvaluationSignatories,
    page: 1,
    pageSize: 10,
    sortKey: "cestCode",
    sortDirection: "desc",
  });

  return (
    <ChecklistWorkspaceClient
      rows={checklistData.rows}
      initialPagination={checklistData.pagination}
      initialAvailableYears={checklistData.availableYears}
      projectRequirementSections={projectRequirementSections}
      giaEvaluationSignatories={giaEvaluationSignatories}
    />
  );
}
