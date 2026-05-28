import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { stripHtml } from "@/lib/plain-text";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { getProjectVisibilityFilter } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type SuggestionType = "cest" | "title" | "leader" | "agency";

interface SearchSuggestion {
  id: string;
  type: SuggestionType;
  value: string;
  label: string;
  metadata: {
    province: string;
    year: number;
    status: string;
  };
}

const matchesQuery = (value: string | null | undefined, query: string) =>
  Boolean(value && value.toLowerCase().includes(query));

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasPermission(session.user as any, Permissions.PROJECT_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim();

    if (!query || query.length < 2) {
      return NextResponse.json({ suggestions: [] });
    }

    const queryLower = query.toLowerCase();
    const rawLimit = Number.parseInt(searchParams.get("limit") || "15", 10);
    const suggestionLimit = Number.isNaN(rawLimit)
      ? 15
      : Math.min(25, Math.max(1, rawLimit));
    const projectLimit = Math.min(75, Math.max(25, suggestionLimit * 3));
    const user = session.user as any;
    const visibilityFilter = getProjectVisibilityFilter({
      id: user.id,
      role: user.role,
      province: user.province ?? undefined,
      email: user.email ?? undefined,
    } as any);

    const projects = await prisma.project.findMany({
      where: {
        AND: [
          { deleted: false, isDraft: false },
          visibilityFilter,
          {
            OR: [
              { cestCode: { contains: query, mode: "insensitive" } },
              { title: { contains: query, mode: "insensitive" } },
              { projectLeader: { contains: query, mode: "insensitive" } },
              {
                secondaryProjectLeader: {
                  contains: query,
                  mode: "insensitive",
                },
              },
              { implementingAgency: { contains: query, mode: "insensitive" } },
              {
                secondaryImplementingAgency: {
                  contains: query,
                  mode: "insensitive",
                },
              },
            ],
          },
        ],
      },
      select: {
        id: true,
        cestCode: true,
        title: true,
        projectLeader: true,
        secondaryProjectLeader: true,
        implementingAgency: true,
        secondaryImplementingAgency: true,
        province: true,
        year: true,
        status: true,
      },
      orderBy: { updatedAt: "desc" },
      take: projectLimit,
    });

    const suggestions: SearchSuggestion[] = [];
    const seenValues = new Set<string>();

    const addSuggestion = (
      project: (typeof projects)[number],
      type: SuggestionType,
      idPrefix: string,
      value: string | null | undefined,
    ) => {
      const cleanValue = value?.trim();
      if (!cleanValue) return;

      const dedupeKey = cleanValue.toLowerCase();
      if (seenValues.has(dedupeKey)) return;
      seenValues.add(dedupeKey);

      suggestions.push({
        id: `${idPrefix}-${project.id}`,
        type,
        value: cleanValue,
        label: cleanValue,
        metadata: {
          province: project.province,
          year: project.year,
          status: project.status,
        },
      });
    };

    for (const project of projects) {
      if (matchesQuery(project.cestCode, queryLower)) {
        addSuggestion(project, "cest", "cest", project.cestCode);
      }
    }

    for (const project of projects) {
      const title = stripHtml(project.title);
      if (
        matchesQuery(project.title, queryLower) ||
        matchesQuery(title, queryLower)
      ) {
        addSuggestion(project, "title", "title", title);
      }
    }

    for (const project of projects) {
      if (matchesQuery(project.projectLeader, queryLower)) {
        addSuggestion(project, "leader", "leader", project.projectLeader);
      }
      if (matchesQuery(project.secondaryProjectLeader, queryLower)) {
        addSuggestion(
          project,
          "leader",
          "secondary-leader",
          project.secondaryProjectLeader,
        );
      }
    }

    for (const project of projects) {
      if (matchesQuery(project.implementingAgency, queryLower)) {
        addSuggestion(project, "agency", "agency", project.implementingAgency);
      }
      if (matchesQuery(project.secondaryImplementingAgency, queryLower)) {
        addSuggestion(
          project,
          "agency",
          "secondary-agency",
          project.secondaryImplementingAgency,
        );
      }
    }

    return NextResponse.json({
      suggestions: suggestions.slice(0, suggestionLimit),
    });
  } catch (error) {
    logger.error("Search suggestions error:", error);
    return NextResponse.json(
      { error: "Failed to fetch suggestions" },
      { status: 500 },
    );
  }
}
