/** [id] Page Component */
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import { ProjectDetailClient } from "@/components/projects/project-detail-client";
import { Metadata, ResolvingMetadata } from "next";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const stripHtml = (text?: string | null) =>
  text
    ? text
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    : "";

export async function generateMetadata(
  { params }: Props,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { id } = await params;

  const project = await prisma.project.findUnique({
    where: { id },
    select: {
      title: true,
      objectives: true,
      deleted: true,
    },
  });

  if (!project || project.deleted) {
    return {
      title: "Project Not Found",
    };
  }

  const previousImages = (await parent).openGraph?.images || [];
  const plainTitle = stripHtml(project.title) || "CEST Project Detail";
  const plainDescription =
    stripHtml(project.objectives).slice(0, 200) || "CEST Project Detail";

  return {
    title: plainTitle,
    description: plainDescription,
    openGraph: {
      title: plainTitle,
      description: plainDescription,
      images: [...previousImages],
    },
    twitter: {
      card: "summary_large_image",
      title: plainTitle,
      description: plainDescription,
      images: [...previousImages],
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  if (!session) redirect("/login");

  // RBAC: Check view permission
  if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
    redirect("/403");
  }

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      notifications: {
        orderBy: { sentAt: "desc" },
        take: 50,
        select: {
          id: true,
          sentAt: true,
          triggerType: true,
          channel: true,
          recipient: true,
          status: true,
          retriedAt: true,
        },
      },
      auditLogs: {
        orderBy: { changedAt: "desc" },
        take: 50,
        select: {
          id: true,
          field: true,
          oldValue: true,
          newValue: true,
          changedAt: true,
          user: { select: { name: true } },
        },
      },
    },
  });

  if (!project || project.deleted) notFound();

  const role = session.user.role;
  const userProvince = session.user.province;

  if (
    role === "COORDINATOR" &&
    userProvince &&
    project.province !== userProvince
  ) {
    redirect("/403");
  }

  if (
    role === "DATA_MANAGER" &&
    userProvince &&
    project.province !== userProvince
  ) {
    redirect("/403");
  }

  if (
    role === "PROJECT_LEADER" &&
    project.projectLeaderEmail !== session.user.email &&
    project.secondaryProjectLeaderEmail !== session.user.email
  ) {
    redirect("/403");
  }

  const serialized = {
    ...project,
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
      : null,
    totalFunding: Number(project.totalFunding),
    utilizationRate: project.utilizationRate
      ? Number(project.utilizationRate)
      : null,
    dateOfFundRelease: project.dateOfFundRelease?.toISOString() || null,
    projectStart: project.projectStart?.toISOString() || null,
    projectEnd: project.projectEnd?.toISOString() || null,
    semestralDeadline: project.semestralDeadline?.toISOString() || null,
    liquidationDueDate: project.liquidationDueDate?.toISOString() || null,
    geoTaggedAt: project.geoTaggedAt?.toISOString() || null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    notifications: project.notifications.map((n: any) => ({
      ...n,
      sentAt: n.sentAt.toISOString(),
      retriedAt: n.retriedAt?.toISOString() || null,
    })),
    auditLogs: project.auditLogs.map((a: any) => ({
      ...a,
      changedAt: a.changedAt.toISOString(),
    })),
  };

  return <ProjectDetailClient project={serialized} role={role} />;
}
