"use client";

import { useState, useRef, useCallback } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileUploadField } from "@/components/ui/file-upload-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import {
  formatCoordinate,
  validateCoordinates,
  type MapProject,
} from "./map-types";

interface GeoTagModalProps {
  clickedPos: [number, number];
  projects: MapProject[];
  geoAddress: string;
  geoMunicipality: string;
  geoBarangay: string;
  onMunicipalityChange: (v: string) => void;
  onBarangayChange: (v: string) => void;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Modal for assigning geo-tags (single or bulk) to projects.
 * Supports single-project pin drop and CSV-based bulk upload.
 */
export function GeoTagModal({
  clickedPos,
  projects,
  geoAddress,
  geoMunicipality,
  geoBarangay,
  onMunicipalityChange,
  onBarangayChange,
  onClose,
  onSaved,
}: GeoTagModalProps) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);

  const [geoProject, setGeoProject] = useState("");
  const [coordinateFormat, setCoordinateFormat] = useState("decimal");
  const [bulkGeoMode, setBulkGeoMode] = useState(false);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [csvCoords, setCsvCoords] = useState<[number, number][]>([]);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  /* ── CSV upload handler for distinct per-project coordinates ── */
  const handleCsvUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setCsvFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        const lines = text
          .split("\n")
          .slice(1) // skip header row
          .filter((l) => l.trim());

        const ids: string[] = [];
        const coords: [number, number][] = [];

        for (const line of lines) {
          const parts = line.split(",").map((s) => s.trim());
          // Expected: projectId, latitude, longitude  OR  cestCode, latitude, longitude
          if (parts.length >= 3) {
            const idOrCode = parts[0];
            const lat = parseFloat(parts[1]);
            const lng = parseFloat(parts[2]);
            if (isNaN(lat) || isNaN(lng)) continue;

            const project = projects.find(
              (p) => p.id === idOrCode || p.cestCode === idOrCode,
            );
            if (project) {
              ids.push(project.id);
              coords.push([lat, lng]);
            }
          }
        }

        setSelectedProjects(ids);
        setCsvCoords(coords);
        toast({
          title: t("map.csvParsed"),
          description: t("map.validProjectRows", { count: ids.length }),
        });
      };
      reader.readAsText(file);
    },
    [projects, t, toast],
  );

  /* ── Save single geo-tag ───────────────────────────── */
  const handleSaveSingle = async () => {
    if (!geoProject) {
      toast({ title: t("map.selectProjectFirst"), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/geo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: geoProject,
          latitude: clickedPos[0],
          longitude: clickedPos[1],
          municipality: geoMunicipality || undefined,
          barangay: geoBarangay || undefined,
          locationDescription: geoAddress || undefined,
          geoTagMethod: "MAP_PIN",
          geoTaggedAt: new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
      toast({ title: t("map.geoTagSaved") });
      onSaved();
    } catch {
      toast({ title: t("map.geoTagSaveFailed"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  /* ── Save bulk geo-tags ────────────────────────────── */
  const handleSaveBulk = async () => {
    if (selectedProjects.length === 0) return;
    setSaving(true);
    try {
      const coordinates =
        csvCoords.length > 0
          ? csvCoords
          : selectedProjects.map(() => clickedPos);

      const results = await Promise.all(
        selectedProjects.map(async (projectId, index) => {
          if (index >= coordinates.length) {
            return { projectId, success: false, error: "No coordinates" };
          }
          const [lat, lng] = coordinates[index];
          const v = validateCoordinates(lat, lng);
          if (!v.isValid) {
            return {
              projectId,
              success: false,
              error: v.errors.join(", "),
            };
          }
          const res = await fetch("/api/geo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectId,
              latitude: lat,
              longitude: lng,
              geoTagMethod: "BULK_UPLOAD",
              geoTaggedAt: new Date().toISOString(),
            }),
          });
          if (!res.ok) throw new Error("Failed");
          return { projectId, success: true, warnings: v.warnings };
        }),
      );
      const successful = results.filter((r) => r.success).length;
      toast({
        title: t("map.bulkGeoTagCompleted"),
        description: t("map.projectsUpdated", {
          success: successful,
          total: selectedProjects.length,
        }),
      });
      onSaved();
    } catch {
      toast({ title: t("map.bulkGeoTagFailed"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/40">
      <div className="bg-white dark:bg-gray-900 rounded-lg shadow-xl w-full max-w-md p-5 space-y-4 mx-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">{t("map.setGeoTag")}</h3>
          <button onClick={onClose} aria-label={t("map.closeGeoTagModal")}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Coordinate display */}
        <div className="text-sm space-y-1">
          <div className="flex items-center gap-2">
            <Label className="text-xs font-medium">{t("map.format")}</Label>
            <Select
              value={coordinateFormat}
              onValueChange={setCoordinateFormat}
            >
              <SelectTrigger className="w-24 h-6 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="decimal">{t("map.decimal")}</SelectItem>
                <SelectItem value="dms">DMS</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="font-mono text-xs bg-gray-50 dark:bg-gray-800 p-2 rounded">
            {formatCoordinate(clickedPos[0], clickedPos[1], coordinateFormat)}
          </p>
          {geoAddress && (
            <p className="text-xs text-muted-foreground">{geoAddress}</p>
          )}
        </div>

        {/* Bulk mode toggle */}
        <div className="flex items-center gap-2">
          <Checkbox
            id="bulk-mode"
            checked={bulkGeoMode}
            onCheckedChange={(checked) => setBulkGeoMode(checked as boolean)}
          />
          <Label htmlFor="bulk-mode" className="text-sm">
            {t("map.bulkGeoTaggingMode")}
          </Label>
        </div>

        {!bulkGeoMode ? (
          /* ── Single project ─── */
          <div className="space-y-2">
            <Label>{t("map.assignToProject")}</Label>
            <select
              className="w-full border rounded-md px-3 py-2 text-sm dark:bg-gray-800 dark:border-gray-700"
              value={geoProject}
              onChange={(e) => setGeoProject(e.target.value)}
            >
              <option value="">{t("map.selectProject")}</option>
              {projects
                .filter((p) => !p.latitude || !p.longitude)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.cestCode} - {p.title}
                  </option>
                ))}
            </select>
          </div>
        ) : (
          /* ── Bulk mode ─────── */
          <div className="space-y-2">
            <Label>Selected Projects ({selectedProjects.length})</Label>

            {/* CSV upload for distinct coordinates per project */}
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {t("map.uploadCsvColumns")}{" "}
                <code>cestCode, latitude, longitude</code>
              </p>
              <FileUploadField
                ref={fileRef}
                accept=".csv"
                onChange={handleCsvUpload}
                onClear={() => {
                  setCsvFile(null);
                  setSelectedProjects([]);
                  setCsvCoords([]);
                }}
                selectedFiles={csvFile ? [csvFile] : []}
                description={t("map.csvRowDescription")}
              />
            </div>

            <div className="max-h-32 overflow-y-auto border rounded-md p-2 dark:border-gray-700">
              {selectedProjects.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No projects selected — upload a CSV or add manually
                </p>
              ) : (
                selectedProjects.map((projectId) => {
                  const project = projects.find((p) => p.id === projectId);
                  return project ? (
                    <div
                      key={projectId}
                      className="flex items-center justify-between py-1"
                    >
                      <span className="text-xs">{project.cestCode}</span>
                      <button
                        onClick={() =>
                          setSelectedProjects(
                            selectedProjects.filter((id) => id !== projectId),
                          )
                        }
                        className="text-red-500 hover:text-red-700"
                        aria-label={`Remove ${project.cestCode}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null;
                })
              )}
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const untagged = projects
                  .filter((p) => !p.latitude || !p.longitude)
                  .filter((p) => !selectedProjects.includes(p.id));
                setSelectedProjects([
                  ...selectedProjects,
                  ...untagged.slice(0, 5).map((p) => p.id),
                ]);
              }}
            >
              {t("map.addFiveUntagged")}
            </Button>
          </div>
        )}

        {/* Municipality / Barangay */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">{t("map.municipality")}</Label>
            <Input
              value={geoMunicipality}
              onChange={(e) => onMunicipalityChange(e.target.value)}
              className="text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("map.barangay")}</Label>
            <Input
              value={geoBarangay}
              onChange={(e) => onBarangayChange(e.target.value)}
              className="text-sm"
            />
          </div>
        </div>

        {/* Save button */}
        <Button
          onClick={bulkGeoMode ? handleSaveBulk : handleSaveSingle}
          disabled={
            saving ||
            (!bulkGeoMode && !geoProject) ||
            (bulkGeoMode && selectedProjects.length === 0)
          }
          className="w-full"
        >
          {saving
            ? t("quarterly.config.saving")
            : bulkGeoMode
              ? t("map.bulkSaveProjects", { count: selectedProjects.length })
              : t("map.saveGeoTag")}
        </Button>
      </div>
    </div>
  );
}
