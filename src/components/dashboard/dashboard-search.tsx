"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, ExternalLink } from "lucide-react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { provinceLabels } from "@/lib/types";
import { stripHtml } from "@/lib/plain-text";
import { useTranslation } from "@/hooks/use-translation";

interface Project {
  id: string;
  cestCode: string;
  title: string;
  province: string;
  status: string;
  updatedAt: string;
}

interface DashboardSearchProps {
  projects: Project[];
}

export function DashboardSearch({ projects }: DashboardSearchProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Project[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = () => {
    setIsSearching(true);

    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const filtered = projects.filter((project) => {
      const title = stripHtml(project.title).toLowerCase();
      return (
        title.includes(searchQuery.toLowerCase()) ||
        project.cestCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (provinceLabels[project.province] || project.province)
          .toLowerCase()
          .includes(searchQuery.toLowerCase())
      );
    });

    setSearchResults(filtered.slice(0, 5)); // Limit to 5 results
    setIsSearching(false);
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "ONGOING":
        return "default";
      case "COMPLETED":
      case "CLEARED":
        return "secondary";
      case "TERMINATED":
        return "destructive";
      default:
        return "outline";
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t("dashboard.search.placeholder")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
              className="pl-10"
            />
          </div>
          <Button onClick={handleSearch}>
            <Search className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">{t("common.search")}</span>
          </Button>
        </div>

        {searchQuery && (
          <div className="mt-4 space-y-2">
            {isSearching ? (
              <div className="text-sm text-muted-foreground">
                {t("dashboard.search.searching")}
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                {t("dashboard.search.noProjects")}
              </div>
            ) : (
              searchResults.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="block p-3 rounded-lg border hover:bg-accent transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium">
                          {project.cestCode}
                        </span>
                        <Badge
                          variant={getStatusVariant(project.status)}
                          className="text-xs"
                        >
                          {project.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">
                        {stripHtml(project.title)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {provinceLabels[project.province]} &middot;{" "}
                        {formatDistanceToNow(new Date(project.updatedAt), {
                          addSuffix: true,
                        })}
                      </p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground ml-2 shrink-0" />
                  </div>
                </Link>
              ))
            )}

            {searchResults.length > 0 && (
              <div className="pt-2 border-t">
                <Button variant="outline" size="sm" asChild className="w-full">
                  <Link
                    href={`/projects?search=${encodeURIComponent(searchQuery)}`}
                  >
                    {t("dashboard.search.viewAllResults")}
                  </Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
