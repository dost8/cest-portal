"use client";

import { memo, useEffect, useState } from "react";
import { Popup as MapPopup } from "react-map-gl/maplibre";
import { X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { provinceLabels } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GeoReviewStatus, MapProjectWithApprox } from "./map-types";
import { ENTRY_POINT_OPTIONS, GEO_REVIEW_STATUS_OPTIONS } from "./map-types";
import { useTranslation } from "@/hooks/use-translation";
import { statusMarkerClass } from "./marker-style";

/** Remove HTML tags and decode common entities from stored title text */
function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

interface ProjectPopupProps {
  project: MapProjectWithApprox;
  canReviewGeo?: boolean;
  reviewSaving?: boolean;
  onClose: () => void;
  onReviewGeo?: (status: GeoReviewStatus, notes: string) => void;
}

/** Popup displayed when clicking a project marker on the map */
export const ProjectPopup = memo(function ProjectPopup({
  project,
  canReviewGeo = false,
  reviewSaving = false,
  onClose,
  onReviewGeo,
}: ProjectPopupProps) {
  const { t } = useTranslation();
  const [reviewStatus, setReviewStatus] = useState<GeoReviewStatus>(
    project.geoReviewStatus || "UNREVIEWED",
  );
  const [reviewNotes, setReviewNotes] = useState(project.geoReviewNotes || "");
  const lng = project.longitude ?? project._approxLng;
  const lat = project.latitude ?? project._approxLat;
  const hasExactCoords = project.latitude != null && project.longitude != null;

  useEffect(() => {
    setReviewStatus(project.geoReviewStatus || "UNREVIEWED");
    setReviewNotes(project.geoReviewNotes || "");
  }, [project.geoReviewNotes, project.geoReviewStatus, project.id]);

  if (lng == null || lat == null) return null;

  return (
    <MapPopup
      longitude={lng}
      latitude={lat}
      anchor="center"
      offset={[0, 0]}
      onClose={onClose}
      closeOnClick={false}
      closeButton={false}
      maxWidth="calc(100vw - 2rem)"
    >
      <div className="w-[min(320px,calc(100vw-3rem))] space-y-2 p-1">
        {/* Header — title + badge + close button in one row like a modal */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-sm">{project.cestCode}</span>
              {project._approxLat != null && (
                <span className="text-[10px] font-normal text-orange-600 bg-orange-50 px-1 rounded border border-orange-200 leading-none py-[2px]">
                  {t("map.approxMarker")}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm leading-tight text-muted-foreground">
              {stripHtml(project.title)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 rounded-sm opacity-70 hover:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label={t("common.close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Details */}
        <div className="grid grid-cols-1 gap-x-2 gap-y-1 text-xs min-[360px]:grid-cols-[auto_1fr]">
          <span className="text-muted-foreground whitespace-nowrap">
            {t("profile.location")}
          </span>
          <span>
            {provinceLabels[project.province]}
            {project.municipality && `, ${project.municipality}`}
            {project.barangay && `, ${project.barangay}`}
          </span>

          <span className="text-muted-foreground">{t("projects.year")}</span>
          <span>{project.year}</span>

          <span className="text-muted-foreground">
            {t("projects.projectLeader")}
          </span>
          <span>{project.projectLeader}</span>

          <span className="text-muted-foreground">
            {t("profile.organization")}
          </span>
          <span>{project.implementingAgency}</span>

          <span className="text-muted-foreground">{t("common.status")}</span>
          <span className="flex items-center gap-1">
            <span
              className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${statusMarkerClass(project.status)}`}
            />
            {project.status}
          </span>

          <span className="text-muted-foreground whitespace-nowrap">
            {t("map.geoReview")}
          </span>
          <span>
            {GEO_REVIEW_STATUS_OPTIONS.find(
              (status) => status.value === project.geoReviewStatus,
            )?.label ?? t("map.unreviewed")}
            {project.geoReviewedBy && ` by ${project.geoReviewedBy}`}
          </span>

          <span className="text-muted-foreground whitespace-nowrap">
            {t("projects.fundSource")}
          </span>
          <span>{project.fundSource}</span>

          <span className="text-muted-foreground">{t("reports.funding")}</span>
          <span>{formatCurrency(project.dostFunding)}</span>

          {ENTRY_POINT_OPTIONS.filter((ep) => project[ep.key]).length > 0 && (
            <>
              <span className="text-muted-foreground whitespace-nowrap">
                {t("projects.filters.cestEntryPoint")}
              </span>
              <span>
                {ENTRY_POINT_OPTIONS.filter((ep) => project[ep.key])
                  .map((ep) => ep.label)
                  .join(", ")}
              </span>
            </>
          )}

          {project.technologyDeployed.length > 0 && (
            <>
              <span className="text-muted-foreground">
                {t("projects.step.technology")}
              </span>
              <span>{project.technologyDeployed.join(", ")}</span>
            </>
          )}

          {project.noOfIndividualBeneficiaries != null &&
            project.noOfIndividualBeneficiaries > 0 && (
              <>
                <span className="text-muted-foreground">
                  {t("reports.beneficiaries")}
                </span>
                <span>
                  {project.noOfIndividualBeneficiaries.toLocaleString()}
                </span>
              </>
            )}
        </div>

        {canReviewGeo && hasExactCoords && (
          <div className="space-y-2 border-t pt-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[130px_1fr]">
              <Select
                value={reviewStatus}
                onValueChange={(value) =>
                  setReviewStatus(value as GeoReviewStatus)
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GEO_REVIEW_STATUS_OPTIONS.map((status) => (
                    <SelectItem key={status.value} value={status.value}>
                      {status.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                className="h-8"
                disabled={reviewSaving}
                onClick={() => onReviewGeo?.(reviewStatus, reviewNotes)}
              >
                {reviewSaving
                  ? t("quarterly.config.saving")
                  : t("map.saveReview")}
              </Button>
            </div>
            <Textarea
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder={t("map.reviewNotes")}
              className="min-h-16 text-xs"
              maxLength={1000}
            />
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3 border-t pt-1">
          <a
            href={`/projects/${project.id}`}
            className="text-xs text-blue-600 hover:underline font-medium"
          >
            {t("map.viewFullRecord")}
          </a>
          {project.latitude && project.longitude && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${project.latitude},${project.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-600 hover:underline"
            >
              {t("map.getDirections")}
            </a>
          )}
        </div>
      </div>
    </MapPopup>
  );
});
