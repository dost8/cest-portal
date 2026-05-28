"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import DOMPurify from "isomorphic-dompurify";
import { Button } from "@/components/ui/button";

const MiniMap = dynamic(
  () => import("@/components/projects/mini-map").then((mod) => mod.MiniMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[300px] w-full rounded-md bg-muted animate-pulse" />
    ),
  },
);
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  dashboardTabsListClassName,
  dashboardTabsTriggerClassName,
} from "@/components/ui/tab-styles";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { provinceLabels } from "@/lib/types";
import { ArrowLeft, Edit, MapPin, ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { SendEmailDialog } from "@/components/projects/send-email-dialog";
import { InspectionMatrix } from "@/components/projects/inspection-matrix";
import { format } from "date-fns";
import { PageLayout } from "@/components/layout/page-layout";
import { usePermissions } from "@/hooks/use-permissions";
import { Permissions } from "@/config/permissions";
import { useSession } from "next-auth/react";
import { ShareToChatDialog } from "@/components/chat/share-to-chat-dialog";
import { stripHtml } from "@/lib/plain-text";
import { resolveProjectTypeCategory } from "@/config/checklist-templates";
import { useTranslation } from "@/hooks/use-translation";
import {
  translateGeoTagMethod,
  translateProjectStatus,
  translateProjectType,
} from "@/lib/project-i18n";

interface ProjectDetailClientProps {
  project: Record<string, any>;
  role: string;
}

const RICH_INFO_ALLOWED_TAGS = [
  "a",
  "blockquote",
  "br",
  "code",
  "em",
  "li",
  "ol",
  "p",
  "span",
  "strong",
  "u",
  "ul",
];

function sanitizeRichInfoHtml(value: string) {
  return DOMPurify.sanitize(value, {
    ALLOWED_TAGS: RICH_INFO_ALLOWED_TAGS,
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
  });
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 border-b last:border-0 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide sm:text-sm sm:font-medium sm:normal-case sm:tracking-normal">
        {label}
      </dt>
      <dd className="text-sm sm:col-span-2 whitespace-pre-wrap">
        {value || "-"}
      </dd>
    </div>
  );
}

function RichInfoRow({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  const isHtml = value && (value.startsWith("<") || value.includes("</"));
  const sanitizedHtml = isHtml ? sanitizeRichInfoHtml(value) : "";
  return (
    <div className="flex flex-col gap-0.5 py-2 border-b last:border-0 sm:grid sm:grid-cols-3 sm:gap-4">
      <dt className="text-xs font-semibold text-muted-foreground uppercase tracking-wide sm:text-sm sm:font-medium sm:normal-case sm:tracking-normal">
        {label}
      </dt>
      <dd className="text-sm sm:col-span-2">
        {value ? (
          isHtml ? (
            <div
              className="prose prose-sm max-w-none [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_strong]:font-semibold [&_em]:italic [&_u]:underline"
              dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
            />
          ) : (
            <span className="whitespace-pre-wrap">{value}</span>
          )
        ) : (
          "-"
        )}
      </dd>
    </div>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return "-";
  // Full date: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [year, month, day] = iso.split("-").map(Number);
    return format(new Date(year, month - 1, day), "MMM d, yyyy");
  }
  // Month-only: YYYY-MM
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [year, month] = iso.split("-").map(Number);
    return format(new Date(year, month - 1, 1), "MMM yyyy");
  }
  // Year-only: YYYY
  if (/^\d{4}$/.test(iso)) return iso;
  // ISO timestamp (fallback for legacy data)
  try {
    const d = new Date(iso);
    if (!isNaN(d.getTime())) return format(d, "MMM d, yyyy");
  } catch {}
  // Unrecognised format — return as-is (e.g., "Complied", "28 2026")
  return iso;
}

function formatCurrency(value: number | null) {
  if (value === null || value === undefined) return "-";
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

const statusVariant: Record<
  string,
  "default" | "secondary" | "outline" | "destructive"
> = {
  ONGOING: "default",
  COMPLETED: "secondary",
  SUSPENDED: "outline",
  TERMINATED: "destructive",
};

export function ProjectDetailClient({
  project,
  role,
}: ProjectDetailClientProps) {
  const { data: session } = useSession();
  const { can } = usePermissions();
  const { t } = useTranslation();
  const plainTitle = stripHtml(project.title) || "";
  const projectType = resolveProjectTypeCategory(project);

  const user = session?.user;
  const canEditBase = can(Permissions.PROJECT_EDIT);

  let canEdit = false;
  if (canEditBase) {
    if (role === "ADMIN") {
      canEdit = true;
    } else if (role === "DATA_MANAGER") {
      // Data Managers can only edit projects in their province
      canEdit = !!user?.province && user.province === project.province;
    } else if (role === "PROJECT_LEADER") {
      // Project Leaders can only edit their own projects
      canEdit =
        user?.email === project.projectLeaderEmail ||
        user?.email === project.secondaryProjectLeaderEmail;
    } else {
      canEdit = false;
    }
  }

  return (
    <PageLayout
      header={{
        title: (
          <div className="flex items-center gap-2">
            {project.cestCode}
            <Badge variant={statusVariant[project.status] || "outline"}>
              {translateProjectStatus(project.status, t)}
            </Badge>
          </div>
        ),
        description: t("projects.detail.description"),
        // breadcrumbs intentionally omitted for cleaner view
        actions: (
          <div className="flex flex-wrap items-center gap-2">
            {project.isDraft && (
              <Badge variant="outline">{t("projects.status.draft")}</Badge>
            )}

            <Button asChild variant="outline" size="sm">
              <Link href="/projects">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("common.back")}
              </Link>
            </Button>

            <ShareToChatDialog
              title={plainTitle}
              description={project.implementingAgency || ""}
              link={`/projects/${project.id}`}
              metadata={{
                code: project.cestCode,
                status: translateProjectStatus(project.status, t),
                province: provinceLabels[project.province],
              }}
            />
            {canEdit && (
              <>
                <SendEmailDialog
                  projectId={project.id}
                  projectLeaderEmail={project.projectLeaderEmail}
                  secondaryProjectLeaderEmail={
                    project.secondaryProjectLeaderEmail
                  }
                  agencyEmail={project.agencyEmail}
                  cestCode={project.cestCode}
                  semestralDeadline={project.semestralDeadline}
                  semestralReportingDeadline={
                    project.semestralReportingDeadline
                  }
                  liquidationDueDate={project.liquidationDueDate}
                  projectEnd={project.projectEnd}
                />
                <Button asChild size="sm">
                  <Link href={`/projects/${project.id}/edit?from=view`}>
                    <Edit className="mr-2 h-4 w-4" />
                    {t("common.edit")}
                  </Link>
                </Button>
              </>
            )}
          </div>
        ),
      }}
    >
      <Tabs defaultValue="basic">
        <TabsList
          className={`flex w-full flex-wrap ${dashboardTabsListClassName}`}
        >
          <TabsTrigger
            value="basic"
            className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
          >
            {t("projects.step.basicInfo")}
          </TabsTrigger>
          <TabsTrigger
            value="timeline"
            className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
          >
            {t("projects.step.timelineStatus")}
          </TabsTrigger>
          {can(Permissions.PROJECT_FUNDING_VIEW) && (
            <TabsTrigger
              value="funding"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.step.funding")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_BENEFICIARIES_VIEW) && (
            <TabsTrigger
              value="beneficiaries"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.step.beneficiaries")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_TECHNOLOGY_VIEW) && (
            <TabsTrigger
              value="technology"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.step.technology")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_ECONOMIC_VIEW) && (
            <TabsTrigger
              value="economic"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.field.economicDevelopment")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_LIQUIDATION_VIEW) && (
            <TabsTrigger
              value="liquidation"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.step.liquidation")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_DONATION_VIEW) && (
            <TabsTrigger
              value="donation"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("checklists.donation")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_INSPECTION_VIEW) && (
            <TabsTrigger
              value="inspection"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.detail.inspection")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_GEO_VIEW) && (
            <TabsTrigger
              value="geo"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.detail.geoLocation")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_NOTIFICATIONS_VIEW) && (
            <TabsTrigger
              value="notifications"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.detail.notifications")}
            </TabsTrigger>
          )}
          {can(Permissions.PROJECT_AUDIT_VIEW) && (
            <TabsTrigger
              value="audit"
              className={`${dashboardTabsTriggerClassName} whitespace-nowrap`}
            >
              {t("projects.detail.auditLog")}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="basic">
          <Card>
            <CardHeader>
              <CardTitle>{t("projects.step.basicInformation")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl>
                <InfoRow
                  label={t("projects.province")}
                  value={provinceLabels[project.province]}
                />
                <InfoRow
                  label={t("projects.field.cestGiaCodeNo")}
                  value={project.cestCode}
                />
                <InfoRow
                  label={t("projects.field.projectTitle")}
                  value={plainTitle}
                />
                <InfoRow
                  label={t("projects.field.projectType")}
                  value={translateProjectType(
                    projectType.code,
                    projectType.label,
                    t,
                  )}
                />
                <InfoRow label={t("projects.year")} value={project.year} />
                <InfoRow
                  label={t("projects.field.implementingAgency")}
                  value={project.implementingAgency}
                />
                <InfoRow
                  label={t("projects.field.projectLeader")}
                  value={project.projectLeader}
                />
                <InfoRow
                  label={t("projects.field.leaderEmail")}
                  value={project.projectLeaderEmail}
                />
                <InfoRow
                  label={t("projects.field.leaderMobile")}
                  value={project.projectLeaderMobile}
                />
                <InfoRow
                  label={t("projects.field.secondaryImplementingAgency")}
                  value={project.secondaryImplementingAgency}
                />
                <InfoRow
                  label={t("projects.field.secondaryProjectLeader")}
                  value={project.secondaryProjectLeader}
                />
                <InfoRow
                  label={t("projects.field.secondaryLeaderEmail")}
                  value={project.secondaryProjectLeaderEmail}
                />
                <InfoRow
                  label={t("projects.field.secondaryLeaderMobile")}
                  value={project.secondaryProjectLeaderMobile}
                />
                <InfoRow
                  label={t("projects.field.agencyContact")}
                  value={project.agencyContactPerson}
                />
                <InfoRow
                  label={t("projects.field.agencyEmail")}
                  value={project.agencyEmail}
                />
                <InfoRow
                  label={t("projects.field.agencyMobile")}
                  value={project.agencyMobile}
                />
                <InfoRow
                  label={t("projects.field.dateOfFundRelease")}
                  value={formatDate(project.dateOfFundRelease)}
                />
                <InfoRow
                  label={t("projects.field.checkLddapNo")}
                  value={project.checkLddapNo}
                />
                <InfoRow
                  label={t("fundUtil.fundSource")}
                  value={project.fundSource}
                />
                <InfoRow
                  label={t("projects.field.driveLinkScannedDocs")}
                  value={
                    project.driveLink ? (
                      <a
                        href={project.driveLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        {t("projects.field.openDrive")}{" "}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null
                  }
                />
                <InfoRow
                  label={t("projects.field.remarksReconciliation")}
                  value={project.remarks}
                />
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <CardTitle>{t("projects.step.timelineStatus")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl>
                <InfoRow
                  label={t("projects.field.startDate")}
                  value={formatDate(project.projectStart)}
                />
                <InfoRow
                  label={t("projects.field.endDate")}
                  value={formatDate(project.projectEnd)}
                />
                <RichInfoRow
                  label={t("projects.field.extensionRealignment")}
                  value={project.extensionRealignment}
                />
                <InfoRow
                  label={t("projects.projectStatus")}
                  value={
                    <Badge variant={statusVariant[project.status] || "outline"}>
                      {translateProjectStatus(project.status, t)}
                    </Badge>
                  }
                />
                <InfoRow
                  label={t("projects.field.dueForLiquidation")}
                  value={formatDate(project.liquidationDueDate)}
                />
                <InfoRow
                  label={t("projects.field.firstSemestralDeadline")}
                  value={formatDate(project.semestralDeadline)}
                />
                <InfoRow
                  label={t("projects.field.firstSemestralReportStatus")}
                  value={project.firstSemestralDeadline}
                />
                <InfoRow
                  label={t("projects.field.secondSemestralDeadline")}
                  value={formatDate(project.semestralReportingDeadline)}
                />
                <InfoRow
                  label={t("projects.field.secondSemestralReportStatus")}
                  value={project.secondSemestralDeadline}
                />
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        {can(Permissions.PROJECT_FUNDING_VIEW) && (
          <TabsContent value="funding">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.step.funding")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.dostAmountDisbursed")}
                    value={formatCurrency(project.amountDisbursed)}
                  />
                  <InfoRow
                    label={t("projects.field.internallyManaged")}
                    value={project.internallyManaged || "-"}
                  />
                  <InfoRow
                    label={t("projects.field.totalDostFunding")}
                    value={formatCurrency(project.dostFunding)}
                  />
                  <InfoRow
                    label={t("projects.field.counterpartFundingSource")}
                    value={project.counterpartFundingSource}
                  />
                  <InfoRow
                    label={t("projects.field.counterpartFundingAmount")}
                    value={formatCurrency(project.counterpartFunding)}
                  />
                  <InfoRow
                    label={t("projects.field.secondaryFundingSource")}
                    value={project.secondaryFundingSource}
                  />
                  <InfoRow
                    label={t("projects.field.secondaryFundingAmount")}
                    value={formatCurrency(project.secondaryFunding)}
                  />
                  <InfoRow
                    label={t("projects.field.totalProjectFunding")}
                    value={formatCurrency(project.totalFunding)}
                  />
                  <InfoRow
                    label={t("projects.field.unexpendedBudget")}
                    value={formatCurrency(project.unexpendedBudget)}
                  />
                  <InfoRow
                    label={t("projects.field.utilizationStatus")}
                    value={project.utilizationOfFundsStatus}
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_BENEFICIARIES_VIEW) && (
          <TabsContent value="beneficiaries">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.step.beneficiaries")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.municipality")}
                    value={project.municipality}
                  />
                  <InfoRow
                    label={t("projects.field.barangay")}
                    value={project.barangay}
                  />
                  <InfoRow
                    label={t("projects.field.nameOfGroupBeneficiaries")}
                    value={project.nameOfGroupBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.gida")}
                    value={project.isGIDA ? t("common.yes") : t("common.no")}
                  />
                  <InfoRow
                    label={t("projects.field.communitiesInConflict")}
                    value={
                      project.isConflictArea ? t("common.yes") : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.womensOrganization")}
                    value={
                      project.isWomensOrg ? t("common.yes") : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.indigenousPeople")}
                    value={
                      project.isIndigenousPeople
                        ? t("common.yes")
                        : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.marginalizedCommunity")}
                    value={
                      project.isMarginalizedCommunity
                        ? t("common.yes")
                        : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.noOfCommunities")}
                    value={project.noOfCommunities}
                  />
                  <InfoRow
                    label={t("projects.field.noOfGroupBeneficiaries")}
                    value={project.noOfGroupBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.individualMale")}
                    value={project.individualBeneficiariesMale}
                  />
                  <InfoRow
                    label={t("projects.field.individualFemale")}
                    value={project.individualBeneficiariesFemale}
                  />
                  <InfoRow
                    label={t("projects.field.individualTotal")}
                    value={project.noOfIndividualBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.pwd")}
                    value={project.pwdBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.seniorCitizen")}
                    value={project.seniorCitizenBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.farmers")}
                    value={project.farmerBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.fisherfolk")}
                    value={project.fisherfolkBeneficiaries}
                  />
                  <InfoRow
                    label={t("projects.field.personsDeprivedOfLiberty")}
                    value={project.personsDeprivedOfLiberty}
                  />
                  <InfoRow
                    label={t("projects.field.fourPsCount")}
                    value={project.fourPsCount}
                  />
                  <InfoRow
                    label={t("projects.field.noOf4PsBeneficiaries")}
                    value={project.noOf4PsBeneficiaries}
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_TECHNOLOGY_VIEW) && (
          <TabsContent value="technology">
            <Card>
              <CardHeader>
                <CardTitle>
                  {t("projects.step.technologyEntryPoints")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.noOfTechnologiesDeployed")}
                    value={
                      project.noOfTechnologiesDeployed ??
                      project.technologyDeployed?.length
                    }
                  />
                  <RichInfoRow
                    label={t("projects.field.specificTechnologiesDeployed")}
                    value={project.specificTechDeployed}
                  />
                  <InfoRow
                    label={t("projects.field.technologiesTags")}
                    value={
                      project.technologyDeployed?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {project.technologyDeployed.map((t: string) => (
                            <Badge key={t} variant="outline">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  <InfoRow
                    label={t("projects.field.healthNutrition")}
                    value={
                      project.cestHealth ? t("common.yes") : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.economicDevelopment")}
                    value={
                      project.cestEconomic ? t("common.yes") : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.drrmCca")}
                    value={project.cestDrrm ? t("common.yes") : t("common.no")}
                  />
                  <InfoRow
                    label={t("projects.field.environmentalProtection")}
                    value={
                      project.cestEnvironmental
                        ? t("common.yes")
                        : t("common.no")
                    }
                  />
                  <InfoRow
                    label={t("projects.field.humanResourceDev")}
                    value={project.cestHrd ? t("common.yes") : t("common.no")}
                  />
                  <InfoRow
                    label={t("projects.field.trainingToBeConducted")}
                    value={project.trainingToBeConducted}
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_ECONOMIC_VIEW) && (
          <TabsContent value="economic">
            <Card>
              <CardHeader>
                <CardTitle>
                  {t("projects.step.economicInterventions")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.incomeBefore")}
                    value={project.incomeBefore}
                  />
                  <InfoRow
                    label={t("projects.field.incomeAfterAnnual")}
                    value={project.incomeAfter}
                  />
                  <InfoRow
                    label={t("projects.field.incomeChangePercent")}
                    value={
                      project.incomeChangePercent != null
                        ? `${project.incomeChangePercent}%`
                        : null
                    }
                  />
                  <InfoRow
                    label={t("projects.field.productionBefore")}
                    value={project.productionBefore}
                  />
                  <InfoRow
                    label={t("projects.field.productionAfterAnnual")}
                    value={project.productionAfter}
                  />
                  <InfoRow
                    label={t("projects.field.productionChangePercent")}
                    value={
                      project.productionChangePercent != null
                        ? `${project.productionChangePercent}%`
                        : null
                    }
                  />
                  <InfoRow
                    label={t("projects.field.employmentBefore")}
                    value={project.employmentBefore}
                  />
                  <InfoRow
                    label={t("projects.field.employmentAfterAnnual")}
                    value={project.employmentAfter}
                  />
                  <InfoRow
                    label={t("projects.field.employmentChangePercent")}
                    value={
                      project.employmentChangePercent != null
                        ? `${project.employmentChangePercent}%`
                        : null
                    }
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_LIQUIDATION_VIEW) && (
          <TabsContent value="liquidation">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.step.liquidation")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.dateLiquidated")}
                    value={formatDate(project.dateLiquidated)}
                  />
                  <InfoRow
                    label={t("projects.field.amountLiquidated")}
                    value={formatCurrency(project.amountLiquidated)}
                  />
                  <InfoRow
                    label={t("liquidation.status")}
                    value={
                      <Badge variant="outline">
                        {translateProjectStatus(project.liquidationStatus, t)}
                      </Badge>
                    }
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_DONATION_VIEW) && (
          <TabsContent value="donation">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.detail.donationNarrative")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.donationStatus")}
                    value={
                      <Badge variant="outline">
                        {translateProjectStatus(project.donationStatus, t)}
                      </Badge>
                    }
                  />
                  <InfoRow
                    label={t("projects.field.impactToLocality")}
                    value={project.impactToLocality}
                  />
                  <RichInfoRow
                    label={t("projects.field.objectives")}
                    value={project.objectives}
                  />
                  <InfoRow
                    label={t("projects.field.projectAccomplishments")}
                    value={project.accomplishments}
                  />
                </dl>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_INSPECTION_VIEW) && (
          <TabsContent value="inspection">
            <Card>
              <CardContent className="p-4 sm:p-6 lg:p-8">
                <InspectionMatrix
                  projectId={project.id}
                  role={role}
                  canEdit={canEdit}
                />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_GEO_VIEW) && (
          <TabsContent value="geo">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.detail.geoLocation")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl>
                  <InfoRow
                    label={t("projects.field.latitude")}
                    value={project.latitude}
                  />
                  <InfoRow
                    label={t("projects.field.longitude")}
                    value={project.longitude}
                  />
                  <InfoRow
                    label={t("projects.field.municipality")}
                    value={project.municipality}
                  />
                  <InfoRow
                    label={t("projects.field.barangay")}
                    value={project.barangay}
                  />
                  <InfoRow
                    label={t("projects.field.locationDescription")}
                    value={project.locationDescription}
                  />
                  <InfoRow
                    label={t("projects.field.geoTagMethod")}
                    value={translateGeoTagMethod(project.geoTagMethod, t)}
                  />
                  <InfoRow
                    label={t("projects.field.geoTaggedAt")}
                    value={formatDate(project.geoTaggedAt)}
                  />
                  <InfoRow
                    label={t("projects.field.geoTaggedBy")}
                    value={project.geoTaggedBy}
                  />
                </dl>
                {project.latitude && project.longitude && (
                  <div className="mt-4 space-y-4">
                    <MiniMap lat={project.latitude} lng={project.longitude} />
                    <a
                      href={`https://www.google.com/maps?q=${project.latitude},${project.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-primary hover:underline"
                    >
                      <MapPin className="h-4 w-4" />
                      {t("projects.detail.viewOnGoogleMaps")}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_NOTIFICATIONS_VIEW) && (
          <TabsContent value="notifications">
            <Card>
              <CardHeader>
                <CardTitle>
                  {t("projects.detail.notificationHistory")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {project.notifications?.length === 0 ? (
                  <EmptyState
                    title={t("projects.detail.noNotifications")}
                    description={t(
                      "projects.detail.noNotificationsDescription",
                    )}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <Table className="">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("projects.detail.date")}</TableHead>
                          <TableHead>{t("projects.detail.type")}</TableHead>
                          <TableHead>{t("projects.detail.channel")}</TableHead>
                          <TableHead>
                            {t("projects.detail.recipient")}
                          </TableHead>
                          <TableHead>{t("common.status")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {project.notifications?.map((n: any) => (
                          <TableRow key={n.id}>
                            <TableCell className="whitespace-nowrap">
                              {format(new Date(n.sentAt), "MMM d, yyyy HH:mm")}
                            </TableCell>
                            <TableCell>
                              {n.triggerType.replace(/_/g, " ")}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{n.channel}</Badge>
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate">
                              {n.recipient}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  n.status === "sent" ||
                                  n.status === "delivered"
                                    ? "default"
                                    : "destructive"
                                }
                              >
                                {n.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {can(Permissions.PROJECT_AUDIT_VIEW) && (
          <TabsContent value="audit">
            <Card>
              <CardHeader>
                <CardTitle>{t("projects.detail.auditLog")}</CardTitle>
              </CardHeader>
              <CardContent>
                {project.auditLogs?.length === 0 ? (
                  <EmptyState
                    title={t("projects.detail.noChanges")}
                    description={t("projects.detail.noChangesDescription")}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <Table className="">
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("projects.detail.date")}</TableHead>
                          <TableHead>{t("projects.detail.field")}</TableHead>
                          <TableHead>{t("projects.detail.oldValue")}</TableHead>
                          <TableHead>{t("projects.detail.newValue")}</TableHead>
                          <TableHead>
                            {t("projects.detail.changedBy")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {project.auditLogs?.map((a: any) => (
                          <TableRow key={a.id}>
                            <TableCell className="whitespace-nowrap">
                              {format(
                                new Date(a.changedAt),
                                "MMM d, yyyy HH:mm",
                              )}
                            </TableCell>
                            <TableCell className="font-medium">
                              {a.field}
                            </TableCell>
                            <TableCell className="max-w-[150px] truncate text-muted-foreground">
                              {stripHtml(a.oldValue) || "-"}
                            </TableCell>
                            <TableCell className="max-w-[150px] truncate">
                              {stripHtml(a.newValue) || "-"}
                            </TableCell>
                            <TableCell>{a.user?.name || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </PageLayout>
  );
}
