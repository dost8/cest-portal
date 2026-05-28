"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Trash2,
  Upload,
  Camera,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Pencil,
  AlertTriangle,
  CheckCircle2,
  MinusCircle,
  HelpCircle,
  Loader2,
  Calendar,
  User,
  X,
  Sparkles,
  Tag,
} from "lucide-react";
import { format } from "date-fns";
import { EmptyState } from "@/components/ui/empty-state";
import { useTranslation } from "@/hooks/use-translation";
import { logger } from "@/lib/logger";

interface InspectionItem {
  id: string;
  reportId: string;
  category: string;
  itemName: string;
  description: string | null;
  photoUrl: string | null;
  rating: string;
  remarks: string | null;
  sortOrder: number;
  createdAt: string;
}

interface InspectionReport {
  id: string;
  projectId: string;
  title: string;
  inspectedBy: string;
  inspectedAt: string;
  overallRating: string;
  remarks: string | null;
  items: InspectionItem[];
  createdAt: string;
}

const CATEGORIES = [
  "Equipment",
  "Materials",
  "Infrastructure",
  "Safety",
  "Site Conditions",
  "Documentation",
  "Other",
];
const RATINGS = [
  {
    value: "GOOD",
    label: "Good",
    color: "bg-green-100 text-green-800 border-green-200",
  },
  {
    value: "FAIR",
    label: "Fair",
    color: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  {
    value: "POOR",
    label: "Poor",
    color: "bg-red-100 text-red-800 border-red-200",
  },
  {
    value: "NA",
    label: "N/A",
    color: "bg-gray-100 text-gray-600 border-gray-200",
  },
];

const getInspectionCategoryLabel = (
  category: string,
  t: (key: string) => string,
) =>
  t(
    `projects.inspection.category.${category.replace(/\s+/g, "_").toLowerCase()}`,
  );

const getInspectionRatingLabel = (rating: string, t: (key: string) => string) =>
  t(`projects.inspection.rating.${rating.toLowerCase()}`);

function RatingBadge({ rating }: { rating: string }) {
  const { t } = useTranslation();
  const r = RATINGS.find((x) => x.value === rating) ?? RATINGS[0];
  const Icon =
    rating === "GOOD"
      ? CheckCircle2
      : rating === "FAIR"
        ? AlertTriangle
        : rating === "POOR"
          ? MinusCircle
          : HelpCircle;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${r.color}`}
    >
      <Icon className="h-3 w-3" />
      {getInspectionRatingLabel(r.value, t)}
    </span>
  );
}

function OverallRatingBadge({ rating }: { rating: string }) {
  const { t } = useTranslation();
  const r = RATINGS.find((x) => x.value === rating) ?? RATINGS[0];
  return (
    <span
      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold border ${r.color}`}
    >
      {getInspectionRatingLabel(r.value, t)}
    </span>
  );
}

function PhotoCell({
  item,
  canEdit,
  onPhotoUploaded,
  onViewPhoto,
}: {
  item: InspectionItem;
  canEdit: boolean;
  onPhotoUploaded: (id: string, url: string) => void;
  onViewPhoto: (url: string, label: string) => void;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("itemId", item.id);
      const res = await fetch("/api/inspections/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (data.photoUrl) onPhotoUploaded(item.id, data.photoUrl);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }
  if (item.photoUrl)
    return (
      <div
        className="relative group w-full aspect-video bg-muted rounded-t-lg overflow-hidden cursor-pointer"
        onClick={() => onViewPhoto(item.photoUrl!, item.itemName)}
      >
        <img
          src={item.photoUrl}
          alt={item.itemName}
          className="h-full w-full object-cover"
        />
        {canEdit && (
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Button
              size="sm"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                inputRef.current?.click();
              }}
            >
              <Upload className="h-3 w-3 mr-1" />
              {t("projects.inspection.replace")}
            </Button>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFile}
        />
      </div>
    );
  return (
    <div className="w-full aspect-video bg-muted rounded-t-lg flex flex-col items-center justify-center gap-2 border-b border-dashed">
      {uploading ? (
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      ) : canEdit ? (
        <>
          <Camera className="h-5 w-5 text-muted-foreground" />
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3 w-3 mr-1" />
            {t("projects.inspection.addPhoto")}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFile}
          />
        </>
      ) : (
        <>
          <ImageIcon className="h-6 w-6 text-muted-foreground/30" />
          <span className="text-xs text-muted-foreground">
            {t("projects.inspection.noPhoto")}
          </span>
        </>
      )}
    </div>
  );
}

export function InspectionMatrix({
  projectId,
  role,
  canEdit: canEditProp,
}: {
  projectId: string;
  role: string;
  canEdit?: boolean;
}) {
  const { t } = useTranslation();
  const canEdit =
    canEditProp !== undefined
      ? canEditProp
      : ["ADMIN", "DATA_MANAGER"].includes(role);
  const [reports, setReports] = useState<InspectionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedReports, setExpandedReports] = useState<Set<string>>(
    new Set(),
  );
  const [expandedCategories, setExpandedCategories] = useState<
    Map<string, Set<string>>
  >(new Map());
  const [newReportOpen, setNewReportOpen] = useState(false);
  const [newReportForm, setNewReportForm] = useState({
    title: "",
    inspectedBy: "",
    inspectedAt: format(new Date(), "yyyy-MM-dd"),
    overallRating: "GOOD",
    remarks: "",
  });
  const [savingReport, setSavingReport] = useState(false);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addItemReportId, setAddItemReportId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState({
    category: "Equipment",
    itemName: "",
    description: "",
    rating: "GOOD",
    remarks: "",
  });
  const [savingItem, setSavingItem] = useState(false);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiTags, setAiTags] = useState<string[]>([]);
  const [aiRatingReason, setAiRatingReason] = useState("");
  const captureInputRef = useRef<HTMLInputElement>(null);
  const [editItemOpen, setEditItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InspectionItem | null>(null);
  const [editItemForm, setEditItemForm] = useState({
    category: "",
    itemName: "",
    description: "",
    rating: "GOOD",
    remarks: "",
  });
  const [deleteReportId, setDeleteReportId] = useState<string | null>(null);
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxLabel, setLightboxLabel] = useState("");

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/inspections?limit=25`,
      );
      if (!res.ok) {
        setReports([]);
        return;
      }
      const text = await res.text();
      if (!text) {
        setReports([]);
        return;
      }
      const data = JSON.parse(text);
      const list = Array.isArray(data)
        ? data.map((r: any) => ({ ...r, items: r.items ?? [] }))
        : [];
      setReports(list);
      if (list.length > 0) {
        setExpandedReports(new Set([list[0].id]));
        const cm = new Map<string, Set<string>>();
        list.forEach((r: InspectionReport) =>
          cm.set(r.id, new Set(r.items.map((i) => i.category))),
        );
        setExpandedCategories(cm);
      }
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  function toggleReport(id: string) {
    setExpandedReports((p) => {
      const next = new Set(p);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleCategory(rid: string, cat: string) {
    setExpandedCategories((p) => {
      const next = new Map(p);
      const categories = new Set(next.get(rid) ?? []);
      if (categories.has(cat)) {
        categories.delete(cat);
      } else {
        categories.add(cat);
      }
      next.set(rid, categories);
      return next;
    });
  }

  async function handleCreateReport() {
    if (!newReportForm.title || !newReportForm.inspectedBy) return;
    setSavingReport(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/inspections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newReportForm),
      });
      const report = await res.json();
      setReports((p) => [{ ...report, items: report.items ?? [] }, ...p]);
      setExpandedReports((p) => new Set([...p, report.id]));
      setExpandedCategories((p) => new Map([...p, [report.id, new Set()]]));
      setNewReportOpen(false);
      setNewReportForm({
        title: "",
        inspectedBy: "",
        inspectedAt: format(new Date(), "yyyy-MM-dd"),
        overallRating: "GOOD",
        remarks: "",
      });
    } finally {
      setSavingReport(false);
    }
  }

  async function overlayMetadataOnPhoto(
    file: File,
    timestamp: string,
    coords: { lat: number; lng: number } | null,
  ): Promise<File> {
    return new Promise((resolve) => {
      const img = new window.Image();
      const reader = new FileReader();
      reader.onload = (e) => {
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(file);
            return;
          }

          ctx.drawImage(img, 0, 0);

          const overlayHeight = Math.max(80, img.height * 0.08);
          const padding = overlayHeight * 0.15;
          const fontSize = overlayHeight * 0.22;
          const logoSize = overlayHeight * 0.6;

          ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
          ctx.fillRect(0, img.height - overlayHeight, img.width, overlayHeight);

          const logo = new window.Image();
          logo.crossOrigin = "anonymous";
          logo.onload = () => {
            ctx.drawImage(
              logo,
              padding,
              img.height - overlayHeight + (overlayHeight - logoSize) / 2,
              logoSize,
              logoSize,
            );

            ctx.fillStyle = "white";
            ctx.font = `${fontSize}px sans-serif`;
            const textX = padding * 2 + logoSize;
            const lineHeight = fontSize * 1.3;
            const baseY =
              img.height - overlayHeight + (overlayHeight - lineHeight * 2) / 2;

            ctx.fillText(timestamp, textX, baseY + fontSize);

            if (coords) {
              const locationText = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
              ctx.fillText(locationText, textX, baseY + lineHeight + fontSize);
            }

            canvas.toBlob((blob) => {
              if (blob) {
                const overlayedFile = new File([blob], file.name, {
                  type: file.type,
                });
                resolve(overlayedFile);
              } else {
                resolve(file);
              }
            }, file.type);
          };
          logo.onerror = () => {
            ctx.fillStyle = "white";
            ctx.font = `${fontSize}px sans-serif`;
            const textX = padding;
            const lineHeight = fontSize * 1.3;
            const baseY =
              img.height - overlayHeight + (overlayHeight - lineHeight * 2) / 2;

            ctx.fillText(timestamp, textX, baseY + fontSize);

            if (coords) {
              const locationText = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
              ctx.fillText(locationText, textX, baseY + lineHeight + fontSize);
            }

            canvas.toBlob((blob) => {
              if (blob) {
                const overlayedFile = new File([blob], file.name, {
                  type: file.type,
                });
                resolve(overlayedFile);
              } else {
                resolve(file);
              }
            }, file.type);
          };
          logo.src = "/cest_logo.png";
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleAnalyzePhoto(file: File) {
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/inspections/analyze-photo", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) return;
      const data = await res.json();
      const validCategories = [
        "Equipment",
        "Materials",
        "Infrastructure",
        "Safety",
        "Site Conditions",
        "Documentation",
        "Other",
      ];
      setItemForm((p) => ({
        ...p,
        itemName: data.itemName || p.itemName,
        description: data.description || p.description,
        category: validCategories.includes(data.category)
          ? data.category
          : p.category,
        rating: ["GOOD", "FAIR", "POOR", "NA"].includes(data.suggestedRating)
          ? data.suggestedRating
          : p.rating,
      }));
      setAiTags(data.tags ?? []);
      setAiRatingReason(data.ratingReason ?? "");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAddItem() {
    if (!addItemReportId || !itemForm.itemName) return;
    setSavingItem(true);
    try {
      const res = await fetch(`/api/inspections/${addItemReportId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(itemForm),
      });
      const item = await res.json();
      if (capturedFile && item.id) {
        const fd = new FormData();
        fd.append("file", capturedFile);
        fd.append("itemId", item.id);
        const upRes = await fetch("/api/inspections/upload", {
          method: "POST",
          body: fd,
        });
        const upData = await upRes.json();
        if (upData.photoUrl) item.photoUrl = upData.photoUrl;
      }
      setReports((p) =>
        p.map((r) =>
          r.id === addItemReportId ? { ...r, items: [...r.items, item] } : r,
        ),
      );
      setExpandedCategories((p) => {
        const n = new Map(p);
        const c = new Set(n.get(addItemReportId!) ?? []);
        c.add(itemForm.category);
        n.set(addItemReportId!, c);
        return n;
      });
      setAddItemOpen(false);
      setItemForm({
        category: "Equipment",
        itemName: "",
        description: "",
        rating: "GOOD",
        remarks: "",
      });
      setCapturedFile(null);
      setCapturedPreview(null);
      setAiTags([]);
      setAiRatingReason("");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleEditItem() {
    if (!editingItem) return;
    setSavingItem(true);
    try {
      const res = await fetch(
        `/api/inspections/${editingItem.reportId}/items/${editingItem.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editItemForm),
        },
      );
      const updated = await res.json();
      setReports((p) =>
        p.map((r) =>
          r.id === editingItem.reportId
            ? {
                ...r,
                items: r.items.map((i) => (i.id === updated.id ? updated : i)),
              }
            : r,
        ),
      );
      setEditItemOpen(false);
      setEditingItem(null);
    } finally {
      setSavingItem(false);
    }
  }

  async function handleDeleteReport() {
    if (!deleteReportId) return;
    await fetch(`/api/inspections/${deleteReportId}`, { method: "DELETE" });
    setReports((p) => p.filter((r) => r.id !== deleteReportId));
    setDeleteReportId(null);
  }

  async function handleDeleteItem() {
    if (!deleteItemId) return;
    const report = reports.find((r) =>
      r.items.some((i) => i.id === deleteItemId),
    );
    if (!report) return;
    await fetch(`/api/inspections/${report.id}/items/${deleteItemId}`, {
      method: "DELETE",
    });
    setReports((p) =>
      p.map((r) =>
        r.id === report.id
          ? { ...r, items: r.items.filter((i) => i.id !== deleteItemId) }
          : r,
      ),
    );
    setDeleteItemId(null);
  }

  function handlePhotoUploaded(itemId: string, photoUrl: string) {
    setReports((p) =>
      p.map((r) => ({
        ...r,
        items: r.items.map((i) => (i.id === itemId ? { ...i, photoUrl } : i)),
      })),
    );
  }

  function openEditItem(item: InspectionItem) {
    setEditingItem(item);
    setEditItemForm({
      category: item.category,
      itemName: item.itemName,
      description: item.description ?? "",
      rating: item.rating,
      remarks: item.remarks ?? "",
    });
    setEditItemOpen(true);
  }

  if (loading)
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="min-w-0 text-base font-semibold leading-6">
          {t("projects.inspection.title")}
        </h3>
        {canEdit && (
          <Button
            className="w-full sm:w-auto"
            onClick={() => setNewReportOpen(true)}
          >
            <Plus className="h-4 w-4 mr-2" />
            {t("projects.inspection.newInspection")}
          </Button>
        )}
      </div>

      {reports.length === 0 ? (
        <div className="py-8">
          <EmptyState
            title={t("projects.inspection.noReports")}
            description={t("projects.inspection.noReportsDescription")}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const isExpanded = expandedReports.has(report.id);
            const catMap = new Map<string, InspectionItem[]>();
            report.items.forEach((item) => {
              const l = catMap.get(item.category) ?? [];
              l.push(item);
              catMap.set(item.category, l);
            });
            const total = report.items.length;
            const good = report.items.filter((i) => i.rating === "GOOD").length;
            const poor = report.items.filter((i) => i.rating === "POOR").length;
            return (
              <Card key={report.id} className="overflow-hidden">
                <CardHeader
                  className="cursor-pointer select-none hover:bg-muted/30 transition-colors py-4"
                  onClick={() => toggleReport(report.id)}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <div className="min-w-0">
                        <CardTitle className="text-base truncate">
                          {report.title}
                        </CardTitle>
                        <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" />
                            {report.inspectedBy}
                          </span>
                          {report.inspectedAt &&
                            !isNaN(new Date(report.inspectedAt).getTime()) && (
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {format(
                                  new Date(report.inspectedAt),
                                  "MMM d, yyyy",
                                )}
                              </span>
                            )}
                          <span>
                            {t(
                              total === 1
                                ? "projects.inspection.itemCount"
                                : "projects.inspection.itemsCount",
                              { count: total },
                            )}
                          </span>
                          {total > 0 && (
                            <span className="text-green-600">
                              {t("projects.inspection.goodCount", {
                                count: good,
                              })}
                            </span>
                          )}
                          {poor > 0 && (
                            <span className="text-red-600">
                              {t("projects.inspection.poorCount", {
                                count: poor,
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <OverallRatingBadge rating={report.overallRating} />
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 action-icon-button-delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteReportId(report.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                {isExpanded && (
                  <CardContent className="pt-0 pb-4 px-4 space-y-4">
                    {report.remarks && (
                      <p className="text-sm text-muted-foreground italic border-l-2 pl-3">
                        {report.remarks}
                      </p>
                    )}
                    {catMap.size === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-6">
                        {t("projects.inspection.noItemsYet")}
                      </p>
                    )}
                    {Array.from(catMap.entries()).map(([category, items]) => {
                      const isCatOpen =
                        expandedCategories.get(report.id)?.has(category) ??
                        true;
                      return (
                        <div
                          key={category}
                          className="border rounded-lg overflow-hidden"
                        >
                          <button
                            className="w-full flex items-center justify-between px-4 py-2.5 bg-muted/50 hover:bg-muted/80 transition-colors text-left"
                            onClick={() => toggleCategory(report.id, category)}
                          >
                            <div className="flex items-center gap-2">
                              {isCatOpen ? (
                                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                              <span className="text-sm font-semibold">
                                {getInspectionCategoryLabel(category, t)}
                              </span>
                              <Badge
                                variant="secondary"
                                className="text-xs h-5"
                              >
                                {items.length}
                              </Badge>
                            </div>
                            <div className="flex gap-1">
                              {RATINGS.map((r) => {
                                const cnt = items.filter(
                                  (i) => i.rating === r.value,
                                ).length;
                                return cnt === 0 ? null : (
                                  <span
                                    key={r.value}
                                    className={`text-xs px-1.5 py-0.5 rounded border ${r.color}`}
                                  >
                                    {cnt} {getInspectionRatingLabel(r.value, t)}
                                  </span>
                                );
                              })}
                            </div>
                          </button>
                          {isCatOpen && (
                            <div className="p-3">
                              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                {items.map((item) => (
                                  <div
                                    key={item.id}
                                    className="border rounded-lg overflow-hidden bg-card flex flex-col"
                                  >
                                    <PhotoCell
                                      item={item}
                                      canEdit={canEdit}
                                      onPhotoUploaded={handlePhotoUploaded}
                                      onViewPhoto={(url, label) => {
                                        setLightboxUrl(url);
                                        setLightboxLabel(label);
                                      }}
                                    />
                                    <div className="p-2 space-y-1.5 flex-1 flex flex-col">
                                      <p className="text-xs font-semibold leading-tight truncate">
                                        {item.itemName}
                                      </p>
                                      {item.description && (
                                        <p className="text-xs text-muted-foreground leading-tight line-clamp-2">
                                          {item.description}
                                        </p>
                                      )}
                                      <RatingBadge rating={item.rating} />
                                      {item.remarks && (
                                        <p className="text-xs text-muted-foreground italic leading-tight line-clamp-2">
                                          {item.remarks}
                                        </p>
                                      )}
                                      {canEdit && (
                                        <div className="flex gap-1 pt-1 mt-auto">
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-1.5 text-xs flex-1 action-icon-button"
                                            onClick={() => openEditItem(item)}
                                          >
                                            <Pencil className="h-3 w-3 mr-1" />
                                            {t("common.edit")}
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 px-1.5 action-icon-button-delete"
                                            onClick={() =>
                                              setDeleteItemId(item.id)
                                            }
                                          >
                                            <Trash2 className="h-3 w-3" />
                                          </Button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setAddItemReportId(report.id);
                          setItemForm({
                            category: "Equipment",
                            itemName: "",
                            description: "",
                            rating: "GOOD",
                            remarks: "",
                          });
                          setAddItemOpen(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1.5" />
                        {t("projects.inspection.addItem")}
                      </Button>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-w-4xl w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              size="icon"
              variant="secondary"
              className="absolute -top-10 right-0"
              onClick={() => setLightboxUrl(null)}
            >
              <X className="h-4 w-4" />
            </Button>
            <p className="text-white text-sm mb-2 font-medium">
              {lightboxLabel}
            </p>
            <div className="relative mx-auto h-[80vh] w-full max-w-full">
              <img
                src={lightboxUrl}
                alt={lightboxLabel}
                className="h-full w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      <Dialog open={newReportOpen} onOpenChange={setNewReportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("projects.inspection.newReport")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("projects.inspection.inspectionTitle")}</Label>
              <Input
                placeholder={t(
                  "projects.inspection.inspectionTitlePlaceholder",
                )}
                value={newReportForm.title}
                onChange={(e) =>
                  setNewReportForm((p) => ({ ...p, title: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.inspectedBy")}</Label>
              <Input
                placeholder={t("projects.inspection.inspectedByPlaceholder")}
                value={newReportForm.inspectedBy}
                onChange={(e) =>
                  setNewReportForm((p) => ({
                    ...p,
                    inspectedBy: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.dateOfInspection")}</Label>
              <Input
                type="date"
                value={newReportForm.inspectedAt}
                onChange={(e) =>
                  setNewReportForm((p) => ({
                    ...p,
                    inspectedAt: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.overallRating")}</Label>
              <Select
                value={newReportForm.overallRating}
                onValueChange={(v) =>
                  setNewReportForm((p) => ({ ...p, overallRating: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RATINGS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {getInspectionRatingLabel(r.value, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("projects.inspection.remarksOptional")}</Label>
              <Textarea
                placeholder={t(
                  "projects.inspection.generalObservationsPlaceholder",
                )}
                value={newReportForm.remarks}
                rows={3}
                onChange={(e) =>
                  setNewReportForm((p) => ({ ...p, remarks: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewReportOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleCreateReport}
              disabled={
                savingReport ||
                !newReportForm.title ||
                !newReportForm.inspectedBy
              }
            >
              {savingReport && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {t("projects.inspection.createReport")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addItemOpen}
        onOpenChange={(o) => {
          setAddItemOpen(o);
          if (!o) {
            setCapturedFile(null);
            setCapturedPreview(null);
            setAiTags([]);
            setAiRatingReason("");
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("projects.inspection.addItem")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="mb-1.5 block">
                {t("projects.inspection.photoAi")}
              </Label>
              {capturedPreview ? (
                <div className="relative rounded-lg overflow-hidden border bg-muted">
                  <div className="relative h-48 w-full">
                    <img
                      src={capturedPreview}
                      alt="captured"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {analyzing && (
                    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2">
                      <Sparkles className="h-6 w-6 text-white animate-pulse" />
                      <span className="text-white text-sm font-medium">
                        {t("projects.inspection.analyzingPhoto")}
                      </span>
                    </div>
                  )}
                  {!analyzing && (
                    <button
                      className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 rounded-full p-1 transition-colors"
                      onClick={() => {
                        setCapturedFile(null);
                        setCapturedPreview(null);
                        setAiTags([]);
                        setAiRatingReason("");
                        if (captureInputRef.current)
                          captureInputRef.current.value = "";
                      }}
                    >
                      <X className="h-3.5 w-3.5 text-white" />
                    </button>
                  )}
                  {!analyzing && aiTags.length > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-3 py-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        <Tag className="h-3 w-3 text-white shrink-0" />
                        {aiTags.map((tag) => (
                          <span
                            key={tag}
                            className="text-xs bg-white/20 text-white px-1.5 py-0.5 rounded"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className="border-2 border-dashed rounded-lg p-6 flex flex-col items-center gap-3 bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => captureInputRef.current?.click()}
                >
                  <Camera className="h-8 w-8 text-muted-foreground" />
                  <div className="text-center">
                    <p className="text-sm font-medium">
                      {t("projects.inspection.takeOrUploadPhoto")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("projects.inspection.aiDetectDescription")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      captureInputRef.current?.click();
                    }}
                  >
                    <Camera className="h-3.5 w-3.5 mr-1.5" />
                    {t("projects.inspection.choosePhoto")}
                  </Button>
                </div>
              )}
              <input
                ref={captureInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;

                  const timestamp = format(new Date(), "MMM d, yyyy h:mm a");

                  if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(
                      async (position) => {
                        const coords = {
                          lat: position.coords.latitude,
                          lng: position.coords.longitude,
                        };

                        const overlayedFile = await overlayMetadataOnPhoto(
                          file,
                          timestamp,
                          coords,
                        );
                        setCapturedFile(overlayedFile);
                        const reader = new FileReader();
                        reader.onload = (ev) =>
                          setCapturedPreview(ev.target?.result as string);
                        reader.readAsDataURL(overlayedFile);
                        handleAnalyzePhoto(file);
                      },
                      async (error) => {
                        logger.error("Geolocation error:", error);

                        const overlayedFile = await overlayMetadataOnPhoto(
                          file,
                          timestamp,
                          null,
                        );
                        setCapturedFile(overlayedFile);
                        const reader = new FileReader();
                        reader.onload = (ev) =>
                          setCapturedPreview(ev.target?.result as string);
                        reader.readAsDataURL(overlayedFile);
                        handleAnalyzePhoto(file);
                      },
                    );
                  } else {
                    const overlayedFile = await overlayMetadataOnPhoto(
                      file,
                      timestamp,
                      null,
                    );
                    setCapturedFile(overlayedFile);
                    const reader = new FileReader();
                    reader.onload = (ev) =>
                      setCapturedPreview(ev.target?.result as string);
                    reader.readAsDataURL(overlayedFile);
                    handleAnalyzePhoto(file);
                  }
                  e.target.value = "";
                }}
              />
            </div>
            {!analyzing && aiRatingReason && (
              <div className="flex items-start gap-2 bg-muted/50 rounded-md px-3 py-2 text-xs text-muted-foreground border">
                <Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                <span>
                  <span className="font-medium text-foreground">
                    {t("projects.inspection.aiAssessment")}:
                  </span>{" "}
                  {aiRatingReason}
                </span>
              </div>
            )}
            <div>
              <Label>{t("projects.inspection.category")}</Label>
              <Select
                value={itemForm.category}
                onValueChange={(v) =>
                  setItemForm((p) => ({ ...p, category: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {getInspectionCategoryLabel(c, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("projects.inspection.itemName")}</Label>
              <Input
                placeholder={t("projects.inspection.itemNamePlaceholder")}
                value={itemForm.itemName}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, itemName: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.descriptionOptional")}</Label>
              <Input
                placeholder={t("projects.inspection.descriptionPlaceholder")}
                value={itemForm.description}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, description: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.conditionRating")}</Label>
              <Select
                value={itemForm.rating}
                onValueChange={(v) => setItemForm((p) => ({ ...p, rating: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RATINGS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {getInspectionRatingLabel(r.value, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("projects.inspection.remarksOptional")}</Label>
              <Textarea
                placeholder={t("projects.inspection.remarksPlaceholder")}
                value={itemForm.remarks}
                rows={2}
                onChange={(e) =>
                  setItemForm((p) => ({ ...p, remarks: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setAddItemOpen(false);
                setCapturedFile(null);
                setCapturedPreview(null);
                setAiTags([]);
                setAiRatingReason("");
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleAddItem}
              disabled={savingItem || !itemForm.itemName || analyzing}
            >
              {savingItem ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : analyzing ? (
                <Sparkles className="h-4 w-4 mr-2 animate-pulse" />
              ) : null}
              {analyzing
                ? t("projects.inspection.analyzing")
                : t("projects.inspection.addItemShort")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editItemOpen} onOpenChange={setEditItemOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("projects.inspection.editItem")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>{t("projects.inspection.category")}</Label>
              <Select
                value={editItemForm.category}
                onValueChange={(v) =>
                  setEditItemForm((p) => ({ ...p, category: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {getInspectionCategoryLabel(c, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("projects.inspection.itemName")}</Label>
              <Input
                value={editItemForm.itemName}
                onChange={(e) =>
                  setEditItemForm((p) => ({ ...p, itemName: e.target.value }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.descriptionOptional")}</Label>
              <Input
                value={editItemForm.description}
                onChange={(e) =>
                  setEditItemForm((p) => ({
                    ...p,
                    description: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <Label>{t("projects.inspection.conditionRating")}</Label>
              <Select
                value={editItemForm.rating}
                onValueChange={(v) =>
                  setEditItemForm((p) => ({ ...p, rating: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RATINGS.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {getInspectionRatingLabel(r.value, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("projects.inspection.remarksOptional")}</Label>
              <Textarea
                value={editItemForm.remarks}
                rows={2}
                onChange={(e) =>
                  setEditItemForm((p) => ({ ...p, remarks: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditItemOpen(false);
                setEditingItem(null);
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleEditItem}
              disabled={savingItem || !editItemForm.itemName}
            >
              {savingItem && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("profile.saveChanges")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteReportId}
        onOpenChange={(o) => !o && setDeleteReportId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.inspection.deleteReportTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("projects.inspection.deleteReportDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteReport}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deleteItemId}
        onOpenChange={(o) => !o && setDeleteItemId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.inspection.deleteItemTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("projects.inspection.deleteItemDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteItem}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
