"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Bookmark,
  BookmarkPlus,
  Trash2,
  Eye,
  Edit,
  Save,
  MoreHorizontal,
  Filter,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";

interface SavedView {
  id: string;
  name: string;
  description?: string;
  filters: Record<string, string>;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SavedViewsProps {
  currentFilters: Record<string, string>;
  onApplyView: (filters: Record<string, string>) => void;
  className?: string;
}

export function SavedViews({
  currentFilters,
  onApplyView,
  className,
}: SavedViewsProps) {
  const { t } = useTranslation();
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [viewName, setViewName] = useState("");
  const [viewDescription, setViewDescription] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [viewToDelete, setViewToDelete] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSavedViews();
  }, []);

  const loadSavedViews = async () => {
    try {
      const response = await fetch("/api/projects/saved-views");
      if (response.ok) {
        const data = await response.json();
        setSavedViews(data.views || []);
      }
    } catch (error) {
      logger.error("Failed to load saved views:", error);
    }
  };

  const saveCurrentView = async () => {
    if (!viewName.trim()) {
      toast({
        title: t("common.error"),
        description: t("projects.savedViews.enterName"),
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/projects/saved-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: viewName.trim(),
          description: viewDescription.trim(),
          filters: currentFilters,
        }),
      });

      if (!response.ok) throw new Error("Failed to save view");

      toast({
        title: t("common.success"),
        description: t("projects.savedViews.saved"),
      });
      setShowSaveDialog(false);
      setViewName("");
      setViewDescription("");
      loadSavedViews();
    } catch (error) {
      toast({
        title: t("common.error"),
        description: t("projects.savedViews.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const deleteView = async (viewId: string) => {
    try {
      const response = await fetch(`/api/projects/saved-views/${viewId}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Failed to delete view");

      toast({
        title: t("common.success"),
        description: t("projects.savedViews.deleted"),
      });
      setDeleteDialogOpen(false);
      setViewToDelete(null);
      loadSavedViews();
    } catch (error) {
      toast({
        title: t("common.error"),
        description: t("projects.savedViews.deleteFailed"),
        variant: "destructive",
      });
    }
  };

  const applyView = (view: SavedView) => {
    onApplyView(view.filters);
    toast({
      title: t("common.success"),
      description: t("projects.savedViews.applied", { name: view.name }),
    });
  };

  const hasActiveFilters = Object.keys(currentFilters).length > 0;
  const isCurrentViewSaved = savedViews.some(
    (view) => JSON.stringify(view.filters) === JSON.stringify(currentFilters),
  );

  return (
    <div className={cn("space-y-4", className)}>
      {/* Save Current View */}
      {hasActiveFilters && !isCurrentViewSaved && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">
                  {t(
                    Object.keys(currentFilters).length === 1
                      ? "projects.savedViews.filterApplied"
                      : "projects.savedViews.filtersApplied",
                    { count: Object.keys(currentFilters).length },
                  )}
                </span>
                <div className="flex items-center gap-1">
                  {Object.entries(currentFilters).map(([key, value]) => (
                    <Badge key={key} variant="secondary" className="text-xs">
                      {key}: {value}
                    </Badge>
                  ))}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSaveDialog(true)}
              >
                <BookmarkPlus className="mr-2 h-4 w-4" />
                {t("projects.savedViews.saveView")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Saved Views List */}
      {savedViews.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bookmark className="h-5 w-5" />
              {t("projects.savedViews")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {savedViews.map((view) => {
                const isActive =
                  JSON.stringify(view.filters) ===
                  JSON.stringify(currentFilters);

                return (
                  <div
                    key={view.id}
                    className={cn(
                      "flex items-center justify-between p-3 rounded-lg border",
                      isActive && "bg-primary/5 border-primary/20",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2">
                        <Bookmark
                          className={cn(
                            "h-4 w-4",
                            isActive ? "text-primary" : "text-muted-foreground",
                          )}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{view.name}</span>
                            {isActive && (
                              <Badge variant="default" className="text-xs">
                                {t("projects.active")}
                              </Badge>
                            )}
                            {view.isDefault && (
                              <Badge variant="outline" className="text-xs">
                                {t("projects.default")}
                              </Badge>
                            )}
                          </div>
                          {view.description && (
                            <p className="text-sm text-muted-foreground">
                              {view.description}
                            </p>
                          )}
                          <div className="flex items-center gap-1 mt-1">
                            {Object.entries(view.filters).map(
                              ([key, value]) => (
                                <Badge
                                  key={key}
                                  variant="secondary"
                                  className="text-xs"
                                >
                                  {key}: {value}
                                </Badge>
                              ),
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => applyView(view)}
                        disabled={isActive}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => applyView(view)}>
                            <Eye className="mr-2 h-4 w-4" />
                            {t("projects.savedViews.applyView")}
                          </DropdownMenuItem>
                          <DropdownMenuItem>
                            <Edit className="mr-2 h-4 w-4" />
                            {t("projects.savedViews.editDetails")}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => {
                              setViewToDelete(view.id);
                              setDeleteDialogOpen(true);
                            }}
                            className="text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            {t("projects.savedViews.deleteView")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Save View Dialog */}
      <AlertDialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.savedViews.saveCurrentView")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("projects.savedViews.saveDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="view-name" className="text-sm font-medium">
                {t("projects.savedViews.viewNameRequired")}
              </label>
              <Input
                id="view-name"
                value={viewName}
                onChange={(e) => setViewName(e.target.value)}
                placeholder={t("projects.savedViews.namePlaceholder")}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="view-description" className="text-sm font-medium">
                {t("projects.savedViews.description")}
              </label>
              <Input
                id="view-description"
                value={viewDescription}
                onChange={(e) => setViewDescription(e.target.value)}
                placeholder={t("projects.savedViews.descriptionPlaceholder")}
              />
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">
                {t("projects.savedViews.filtersToSave")}:
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {Object.entries(currentFilters).map(([key, value]) => (
                  <Badge key={key} variant="secondary" className="text-xs">
                    {key}: {value}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={saveCurrentView} disabled={loading}>
              <Save className="mr-2 h-4 w-4" />
              {t("projects.savedViews.saveView")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("projects.savedViews.deleteSavedView")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("projects.savedViews.deleteDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => viewToDelete && deleteView(viewToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("projects.savedViews.deleteView")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
