"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { MapClientProps, MapProject } from "./map-types";
import { useTranslation } from "@/hooks/use-translation";

function MapDynamicLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex h-[calc(100vh-8rem)] items-center justify-center">
      <p className="text-muted-foreground">{t("map.loading")}</p>
    </div>
  );
}

const MapClient = dynamic(
  () => import("@/components/map/map-client").then((m) => m.MapClient),
  {
    ssr: false,
    loading: () => <MapDynamicLoading />,
  },
);

type MapClientWrapperProps = Omit<MapClientProps, "projects">;

function MapLoadingState() {
  return (
    <div className="space-y-6 p-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-[70vh] w-full rounded-xl" />
    </div>
  );
}

export function MapClientWrapper(props: MapClientWrapperProps) {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<MapProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const fetchProjects = useCallback(
    async (showLoading = false) => {
      if (showLoading) {
        setLoading(true);
      }

      setError(null);

      try {
        const response = await fetch("/api/map/projects", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Failed to load map projects: ${response.status}`);
        }

        const data = await response.json();
        const nextProjects = Array.isArray(data?.projects) ? data.projects : [];

        startTransition(() => {
          setProjects(nextProjects);
        });
      } catch {
        setError(t("map.loadDataFailed"));
      } finally {
        setLoading(false);
      }
    },
    [startTransition, t],
  );

  useEffect(() => {
    void fetchProjects(true);
  }, [fetchProjects]);

  if (loading && projects.length === 0) {
    return <MapLoadingState />;
  }

  if (error && projects.length === 0) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button onClick={() => void fetchProjects(true)}>
          {t("map.retry")}
        </Button>
      </div>
    );
  }

  return (
    <MapClient
      {...props}
      projects={projects}
      onRefreshProjects={() => fetchProjects()}
    />
  );
}
