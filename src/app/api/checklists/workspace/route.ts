import { NextRequest, NextResponse } from "next/server";
import { Permissions } from "@/config/permissions";
import { auth } from "@/lib/auth";
import { getProjectRequirementSections } from "@/lib/checklist-template-data";
import { getChecklistWorkspacePageData } from "@/lib/checklist-workspace-data";
import {
  GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS,
  resolveGiaRpmoEvaluationSignatories,
} from "@/lib/gia-rpmo-evaluation-form";
import { hasPermission } from "@/lib/rbac";
import { getSystemSettingValues } from "@/lib/system-settings";

const canViewChecklistWorkspace = (user: any) =>
  [
    Permissions.CHECKLIST_DOC_VIEW,
    Permissions.DONATION_VIEW,
    Permissions.PROJECT_FUNDING_VIEW,
  ].some((permission) => hasPermission(user, permission));

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = session.user as any;
  if (!canViewChecklistWorkspace(user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const [projectRequirementSections, signatoryValues] = await Promise.all([
    getProjectRequirementSections(),
    getSystemSettingValues([...GIA_RPMO_EVALUATION_SIGNATORY_SETTING_KEYS]),
  ]);

  const page = Number.parseInt(searchParams.get("page") || "1", 10);
  const pageSize = Number.parseInt(searchParams.get("pageSize") || "10", 10);

  const data = await getChecklistWorkspacePageData({
    user,
    projectRequirementSections,
    giaEvaluationSignatories:
      resolveGiaRpmoEvaluationSignatories(signatoryValues),
    page: Number.isNaN(page) ? 1 : page,
    pageSize: Number.isNaN(pageSize) ? 10 : pageSize,
    search: searchParams.get("search"),
    province: searchParams.get("province"),
    year: searchParams.get("year"),
    type: searchParams.get("type"),
    requirements: searchParams.get("requirements"),
    liquidation: searchParams.get("liquidation"),
    donation: searchParams.get("donation"),
    sortKey: searchParams.get("sortKey"),
    sortDirection: searchParams.get("sortDirection") === "asc" ? "asc" : "desc",
  });

  return NextResponse.json(data);
}
