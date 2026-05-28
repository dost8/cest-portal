/** Edit Page Component */
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import { ProjectForm } from "@/components/projects/project-form";
import { canEditProject } from "@/lib/permissions";
import { stripHtml } from "@/lib/plain-text";

export const metadata = {
  title: "Edit Project",
};

/**
 * Ensure a DB string value is HTML so TipTap receives it already wrapped.
 * If the value is plain text (no leading HTML tag), wrap it in <p> tags.
 * This prevents the editor from marking the form dirty on initial load.
 */
function ensureHtml(val: string | null | undefined): string | undefined {
  if (!val) return undefined;
  if (/^\s*<[a-z]/i.test(val)) return val; // already HTML
  return `<p>${val.replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>")}</p>`;
}

export default async function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  const project = await prisma.project.findUnique({
    where: { id },
  });

  if (!project || project.deleted) notFound();

  // Unified permission check
  if (!canEditProject(session.user as any, project)) {
    redirect("/403");
  }

  const initialData = {
    ...project,
    id: project.id,
    technologyDeployed: (() => {
      try {
        return JSON.parse(project.technologyDeployed || "[]");
      } catch {
        return [];
      }
    })(),
    cestEntryPoints: (() => {
      try {
        return JSON.parse(project.cestEntryPoints || "[]");
      } catch {
        return [];
      }
    })(),
    dostFunding: Number(project.dostFunding),
    counterpartFunding: project.counterpartFunding
      ? Number(project.counterpartFunding)
      : undefined,
    totalFunding: Number(project.totalFunding),
    utilizationRate: project.utilizationRate
      ? Number(project.utilizationRate)
      : undefined,
    dateOfFundRelease:
      project.dateOfFundRelease?.toISOString().split("T")[0] || undefined,
    projectStart:
      project.projectStart?.toISOString().split("T")[0] || undefined,
    projectEnd: project.projectEnd?.toISOString().split("T")[0] || undefined,
    semestralDeadline:
      project.semestralDeadline?.toISOString().split("T")[0] || undefined,
    semestralReportingDeadline:
      project.semestralReportingDeadline?.toISOString().split("T")[0] ||
      undefined,
    liquidationDueDate:
      project.liquidationDueDate?.toISOString().split("T")[0] || undefined,
    dateLiquidated:
      project.dateLiquidated?.toISOString().split("T")[0] || undefined,
    geoTagMethod: project.geoTagMethod || undefined,
    latitude: project.latitude || undefined,
    longitude: project.longitude || undefined,
    projectLeaderEmail: project.projectLeaderEmail || undefined,
    projectLeaderMobile: project.projectLeaderMobile || undefined,
    secondaryImplementingAgency:
      project.secondaryImplementingAgency || undefined,
    secondaryProjectLeader: project.secondaryProjectLeader || undefined,
    secondaryProjectLeaderEmail:
      project.secondaryProjectLeaderEmail || undefined,
    secondaryProjectLeaderMobile:
      project.secondaryProjectLeaderMobile || undefined,
    secondaryFundingSource: project.secondaryFundingSource || undefined,
    secondaryFunding: project.secondaryFunding
      ? Number(project.secondaryFunding)
      : undefined,
    agencyEmail: project.agencyEmail || undefined,
    agencyContactPerson: project.agencyContactPerson || undefined,
    agencyMobile: project.agencyMobile || undefined,
    checkLddapNo: project.checkLddapNo || undefined,
    driveLink: project.driveLink || undefined,
    municipality: project.municipality || undefined,
    barangay: project.barangay || undefined,
    locationDescription: project.locationDescription || undefined,
    // Normalize rich-text fields to HTML so TipTap starts in-sync with form
    // and isDirty stays false until the user actually edits something.
    title: stripHtml(project.title),
    extensionRealignment: ensureHtml(project.extensionRealignment),
    specificTechDeployed: ensureHtml(project.specificTechDeployed),
    objectives: ensureHtml(project.objectives),
  };

  return <ProjectForm mode="edit" initialData={initialData as any} />;
}
