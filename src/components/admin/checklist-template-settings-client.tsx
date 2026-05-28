"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import {
  projectTypeCategories,
  type ProjectRequirementSection,
  type ProjectRequirementValue,
} from "@/config/checklist-templates";
import { PageLayout } from "@/components/layout/page-layout";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import {
  GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS,
  type GiaRpmoEvaluationSignatories,
} from "@/lib/gia-rpmo-evaluation-form";
import {
  LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS,
  type LiquidationDocumentLetterSignatory,
} from "@/lib/liquidation-document-letter";

interface ChecklistTemplateSettingsClientProps {
  initialSections: ProjectRequirementSection[];
  initialGiaEvaluationSignatories: GiaRpmoEvaluationSignatories;
  initialLiquidationLetterSignatory: LiquidationDocumentLetterSignatory;
  embedded?: boolean;
}

const cloneSections = (sections: ProjectRequirementSection[]) =>
  sections.map((section) => ({
    ...section,
    items: section.items.map((item) => ({
      ...item,
      appliesTo: [
        ...item.appliesTo,
      ] as ProjectRequirementSection["items"][number]["appliesTo"],
      legacyKeys: item.legacyKeys ? [...item.legacyKeys] : undefined,
    })),
  }));

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 56);

const createUniqueId = (
  label: string,
  existingIds: Set<string>,
  fallback: string,
) => {
  const base = slugify(label) || fallback;
  let next = base;
  let index = 2;
  while (existingIds.has(next)) {
    next = `${base}_${index}`;
    index += 1;
  }
  existingIds.add(next);
  return next;
};

const allSectionIds = (sections: ProjectRequirementSection[]) =>
  new Set(sections.map((section) => section.id));

const allItemIds = (sections: ProjectRequirementSection[]) =>
  new Set(sections.flatMap((section) => section.items.map((item) => item.id)));

export function ChecklistTemplateSettingsClient({
  initialSections,
  initialGiaEvaluationSignatories,
  initialLiquidationLetterSignatory,
  embedded = false,
}: ChecklistTemplateSettingsClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [sections, setSections] = useState<ProjectRequirementSection[]>(() =>
    cloneSections(initialSections),
  );
  const [dirty, setDirty] = useState(false);
  const [giaSignatories, setGiaSignatories] =
    useState<GiaRpmoEvaluationSignatories>(initialGiaEvaluationSignatories);
  const [liquidationSignatory, setLiquidationSignatory] =
    useState<LiquidationDocumentLetterSignatory>(
      initialLiquidationLetterSignatory,
    );
  const [signatoriesDirty, setSignatoriesDirty] = useState(false);
  const [liquidationSignatoryDirty, setLiquidationSignatoryDirty] =
    useState(false);
  const [saving, setSaving] = useState(false);
  const [savingSignatories, setSavingSignatories] = useState(false);
  const [savingLiquidationSignatory, setSavingLiquidationSignatory] =
    useState(false);
  const [resetting, setResetting] = useState(false);
  const projectTypeLabels = [
    t("settings.checklist.projectType.community"),
    t("settings.checklist.projectType.province"),
    t("settings.checklist.projectType.region"),
  ];

  const totals = useMemo(
    () => ({
      sections: sections.length,
      items: sections.reduce(
        (total, section) => total + section.items.length,
        0,
      ),
    }),
    [sections],
  );

  const markDirty = (
    updater: (
      current: ProjectRequirementSection[],
    ) => ProjectRequirementSection[],
  ) => {
    setSections((current) => updater(cloneSections(current)));
    setDirty(true);
  };

  const updateSection = (
    sectionIndex: number,
    values: Partial<ProjectRequirementSection>,
  ) => {
    markDirty((current) => {
      current[sectionIndex] = { ...current[sectionIndex], ...values };
      return current;
    });
  };

  const updateItem = (
    sectionIndex: number,
    itemIndex: number,
    values: Partial<ProjectRequirementSection["items"][number]>,
  ) => {
    markDirty((current) => {
      current[sectionIndex].items[itemIndex] = {
        ...current[sectionIndex].items[itemIndex],
        ...values,
      };
      return current;
    });
  };

  const updateAppliesTo = (
    sectionIndex: number,
    itemIndex: number,
    typeIndex: number,
    value: ProjectRequirementValue,
  ) => {
    markDirty((current) => {
      current[sectionIndex].items[itemIndex].appliesTo[typeIndex] = value;
      return current;
    });
  };

  const updateGiaSignatory = (
    field: keyof GiaRpmoEvaluationSignatories,
    value: string,
  ) => {
    setGiaSignatories((current) => ({ ...current, [field]: value }));
    setSignatoriesDirty(true);
  };

  const updateLiquidationSignatory = (
    field: keyof LiquidationDocumentLetterSignatory,
    value: string,
  ) => {
    setLiquidationSignatory((current) => ({ ...current, [field]: value }));
    setLiquidationSignatoryDirty(true);
  };

  const addSection = () => {
    markDirty((current) => {
      const id = createUniqueId(
        `section_${current.length + 1}`,
        allSectionIds(current),
        "section",
      );
      current.push({
        id,
        title: t("settings.checklist.newSection"),
        items: [],
      });
      return current;
    });
  };

  const addItem = (sectionIndex: number) => {
    markDirty((current) => {
      const id = createUniqueId(
        "new_requirement",
        allItemIds(current),
        "requirement",
      );
      current[sectionIndex].items.push({
        id,
        label: t("settings.checklist.newRequirement"),
        appliesTo: ["required", "required", "required"],
      });
      return current;
    });
  };

  const deleteSection = (sectionIndex: number) => {
    markDirty((current) =>
      current.filter((_, index) => index !== sectionIndex),
    );
  };

  const deleteItem = (sectionIndex: number, itemIndex: number) => {
    markDirty((current) => {
      current[sectionIndex].items = current[sectionIndex].items.filter(
        (_, index) => index !== itemIndex,
      );
      return current;
    });
  };

  const moveSection = (sectionIndex: number, direction: -1 | 1) => {
    markDirty((current) => {
      const nextIndex = sectionIndex + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      [current[sectionIndex], current[nextIndex]] = [
        current[nextIndex],
        current[sectionIndex],
      ];
      return current;
    });
  };

  const moveItem = (
    sectionIndex: number,
    itemIndex: number,
    direction: -1 | 1,
  ) => {
    markDirty((current) => {
      const items = current[sectionIndex].items;
      const nextIndex = itemIndex + direction;
      if (nextIndex < 0 || nextIndex >= items.length) return current;
      [items[itemIndex], items[nextIndex]] = [
        items[nextIndex],
        items[itemIndex],
      ];
      return current;
    });
  };

  const saveTemplate = async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/checklist-templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectRequirementSections: sections }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || t("settings.checklist.saveFailed"));
      }

      const data = await response.json();
      setSections(cloneSections(data.projectRequirementSections));
      setDirty(false);
      router.refresh();
      toast({ title: t("settings.checklist.saved") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("settings.checklist.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const resetTemplate = async () => {
    setResetting(true);
    try {
      const response = await fetch("/api/admin/checklist-templates", {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(t("settings.checklist.resetFailed"));

      const data = await response.json();
      setSections(cloneSections(data.projectRequirementSections));
      setDirty(false);
      router.refresh();
      toast({ title: t("settings.checklist.resetToDefaults") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("settings.checklist.resetFailed"),
        variant: "destructive",
      });
    } finally {
      setResetting(false);
    }
  };

  const saveGiaSignatories = async () => {
    setSavingSignatories(true);
    try {
      const values = Object.fromEntries(
        GIA_RPMO_EVALUATION_SIGNATORY_SETTINGS.map((setting) => [
          setting.key,
          giaSignatories[setting.field],
        ]),
      );
      const response = await fetch(
        "/api/admin/system-settings?group=checklist_templates",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ values }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || t("settings.checklist.giaSaveFailed"));
      }

      setSignatoriesDirty(false);
      router.refresh();
      toast({ title: t("settings.checklist.giaSaved") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("settings.checklist.giaSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setSavingSignatories(false);
    }
  };

  const saveLiquidationSignatory = async () => {
    setSavingLiquidationSignatory(true);
    try {
      const values = Object.fromEntries(
        LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS.map((setting) => [
          setting.key,
          liquidationSignatory[setting.field],
        ]),
      );
      const response = await fetch(
        "/api/admin/system-settings?group=checklist_templates",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ values }),
        },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          data.message || t("settings.checklist.liquidationSaveFailed"),
        );
      }

      setLiquidationSignatoryDirty(false);
      router.refresh();
      toast({ title: t("settings.checklist.liquidationSaved") });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? error.message
            : t("settings.checklist.liquidationSaveFailed"),
        variant: "destructive",
      });
    } finally {
      setSavingLiquidationSignatory(false);
    }
  };

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={resetTemplate}
        disabled={saving || resetting}
      >
        <RotateCcw className="mr-2 h-4 w-4" />
        {t("settings.checklist.restoreDefaults")}
      </Button>
      <Button
        type="button"
        onClick={saveTemplate}
        disabled={!dirty || saving || resetting}
      >
        <Save className="mr-2 h-4 w-4" />
        {saving ? t("settings.savingEllipsis") : t("common.save")}
      </Button>
    </>
  );

  const giaSignatoriesCard = (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base">
            {t("settings.checklist.giaSignatories")}
          </CardTitle>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={saveGiaSignatories}
          disabled={!signatoriesDirty || savingSignatories}
        >
          <Save className="mr-2 h-4 w-4" />
          {savingSignatories
            ? t("settings.savingEllipsis")
            : t("settings.checklist.saveSignatories")}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        {[
          [
            "reviewed",
            t("settings.checklist.reviewedBy"),
            "reviewedBy",
            "reviewedDesignation",
          ],
          [
            "endorsed",
            t("settings.checklist.endorsedForApproval"),
            "endorsedBy",
            "endorsedDesignation",
          ],
        ].map(([id, label, nameField, designationField]) => (
          <div
            key={id}
            className="grid gap-3 rounded-md border border-border/70 bg-background p-3"
          >
            <div className="text-sm font-semibold">{label}</div>
            <div className="grid gap-2">
              <Label htmlFor={`gia-${id}-name`}>
                {t("settings.checklist.name")}
              </Label>
              <Input
                id={`gia-${id}-name`}
                value={
                  giaSignatories[
                    nameField as keyof GiaRpmoEvaluationSignatories
                  ]
                }
                onChange={(event) =>
                  updateGiaSignatory(
                    nameField as keyof GiaRpmoEvaluationSignatories,
                    event.target.value,
                  )
                }
                disabled={savingSignatories}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`gia-${id}-designation`}>
                {t("settings.checklist.designation")}
              </Label>
              <Input
                id={`gia-${id}-designation`}
                value={
                  giaSignatories[
                    designationField as keyof GiaRpmoEvaluationSignatories
                  ]
                }
                onChange={(event) =>
                  updateGiaSignatory(
                    designationField as keyof GiaRpmoEvaluationSignatories,
                    event.target.value,
                  )
                }
                disabled={savingSignatories}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );

  const liquidationSignatoryCard = (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base">
            {t("settings.checklist.liquidationLetterSignatory")}
          </CardTitle>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={saveLiquidationSignatory}
          disabled={!liquidationSignatoryDirty || savingLiquidationSignatory}
        >
          <Save className="mr-2 h-4 w-4" />
          {savingLiquidationSignatory
            ? t("settings.savingEllipsis")
            : t("settings.checklist.saveSignatory")}
        </Button>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3">
        {LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_SETTINGS.map((setting) => (
          <div key={setting.key} className="grid gap-2">
            <Label htmlFor={`liquidation-signatory-${setting.field}`}>
              {t(`settings.checklist.liquidation.${setting.field}`)}
            </Label>
            <Input
              id={`liquidation-signatory-${setting.field}`}
              value={liquidationSignatory[setting.field]}
              onChange={(event) =>
                updateLiquidationSignatory(setting.field, event.target.value)
              }
              disabled={savingLiquidationSignatory}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );

  const content = (
    <>
      <Card className="shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">
              {t("settings.checklist.sections")}
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("settings.checklist.totals", {
                sections: totals.sections,
                items: totals.items,
              })}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={addSection}
            disabled={saving || resetting}
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("settings.checklist.addSection")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {dirty && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              {t("settings.checklist.unsavedChanges")}
            </div>
          )}

          <Accordion type="single" collapsible className="space-y-2">
            {sections.map((section, sectionIndex) => (
              <div key={section.id} className="flex items-start gap-2">
                <AccordionItem
                  value={section.id}
                  className="min-w-0 flex-1 overflow-hidden rounded-md border border-border/70 bg-background shadow-none"
                >
                  <div className="bg-muted/10">
                    <AccordionTrigger className="min-h-14 min-w-0 gap-3 px-3 py-2 text-left hover:no-underline">
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold leading-5">
                          {section.title}
                        </span>
                        <span className="text-xs font-normal leading-4 text-muted-foreground">
                          {t(
                            section.items.length === 1
                              ? "settings.checklist.itemCount"
                              : "settings.checklist.itemsCount",
                            { count: section.items.length },
                          )}
                        </span>
                      </span>
                    </AccordionTrigger>
                  </div>

                  <AccordionContent className="p-0">
                    <div className="grid gap-3 border-t border-border/60 bg-muted/5 p-3 lg:grid-cols-[1fr_auto] lg:items-end">
                      <div className="grid gap-2">
                        <Label htmlFor={`section-${section.id}`}>
                          {t("settings.checklist.sectionName")}
                        </Label>
                        <Input
                          id={`section-${section.id}`}
                          value={section.title}
                          onChange={(event) =>
                            updateSection(sectionIndex, {
                              title: event.target.value,
                            })
                          }
                          disabled={saving || resetting}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addItem(sectionIndex)}
                          disabled={saving || resetting}
                          className="h-10 text-sm lg:h-9"
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          {t("settings.checklist.addRequirement")}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => deleteSection(sectionIndex)}
                          disabled={saving || resetting}
                          className="h-10 text-sm text-destructive hover:text-destructive lg:h-9"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t("settings.checklist.deleteSection")}
                        </Button>
                      </div>
                    </div>

                    <div className="divide-y divide-border/60">
                      {section.items.length === 0 ? (
                        <div className="p-4 text-sm text-muted-foreground">
                          {t("settings.checklist.noItemsInSection")}
                        </div>
                      ) : (
                        <>
                          <div className="hidden gap-3 bg-muted/10 px-3 py-2 text-sm font-medium xl:grid xl:grid-cols-[minmax(320px,1fr)_minmax(420px,1fr)_auto]">
                            <span>{t("settings.checklist.checklistItem")}</span>
                            <span>{t("settings.checklist.requiredFor")}</span>
                            <span className="w-[116px]">
                              <span className="sr-only">
                                {t("common.actions")}
                              </span>
                            </span>
                          </div>
                          {section.items.map((item, itemIndex) => (
                            <div
                              key={item.id}
                              className="grid gap-3 bg-background p-3 xl:grid-cols-[minmax(320px,1fr)_minmax(420px,1fr)_auto] xl:items-center"
                            >
                              <div className="grid gap-2">
                                <Label
                                  htmlFor={`item-${item.id}`}
                                  className="xl:sr-only"
                                >
                                  {t("settings.checklist.checklistItem")}
                                </Label>
                                <Input
                                  id={`item-${item.id}`}
                                  value={item.label}
                                  onChange={(event) =>
                                    updateItem(sectionIndex, itemIndex, {
                                      label: event.target.value,
                                    })
                                  }
                                  disabled={saving || resetting}
                                />
                              </div>

                              <div className="grid gap-2">
                                <Label className="xl:sr-only">
                                  {t("settings.checklist.requiredFor")}
                                </Label>
                                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                  {projectTypeCategories.map(
                                    (projectType, typeIndex) => (
                                      <label
                                        key={projectType.code}
                                        className="flex min-h-9 items-center gap-2 rounded-md border border-border/60 bg-muted/10 px-3 py-2 text-sm"
                                      >
                                        <Checkbox
                                          checked={
                                            item.appliesTo[typeIndex] ===
                                            "required"
                                          }
                                          onCheckedChange={(checked) =>
                                            updateAppliesTo(
                                              sectionIndex,
                                              itemIndex,
                                              typeIndex,
                                              checked ? "required" : "na",
                                            )
                                          }
                                          disabled={saving || resetting}
                                        />
                                        <span className="truncate">
                                          {projectTypeLabels[typeIndex] ??
                                            projectType.label}
                                        </span>
                                      </label>
                                    ),
                                  )}
                                </div>
                              </div>

                              <div className="flex gap-1 xl:justify-end">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    moveItem(sectionIndex, itemIndex, -1)
                                  }
                                  disabled={
                                    itemIndex === 0 || saving || resetting
                                  }
                                  aria-label={t(
                                    "settings.checklist.moveItemUp",
                                  )}
                                  className="h-9 w-9 text-muted-foreground hover:text-foreground"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    moveItem(sectionIndex, itemIndex, 1)
                                  }
                                  disabled={
                                    itemIndex === section.items.length - 1 ||
                                    saving ||
                                    resetting
                                  }
                                  aria-label={t(
                                    "settings.checklist.moveItemDown",
                                  )}
                                  className="h-9 w-9 text-muted-foreground hover:text-foreground"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    deleteItem(sectionIndex, itemIndex)
                                  }
                                  disabled={saving || resetting}
                                  className="h-9 w-9 text-destructive hover:text-destructive"
                                  aria-label={t(
                                    "settings.checklist.deleteItem",
                                  )}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <div className="mt-2 flex shrink-0 gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => moveSection(sectionIndex, -1)}
                    disabled={sectionIndex === 0 || saving || resetting}
                    aria-label={t("settings.checklist.moveSectionUp")}
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => moveSection(sectionIndex, 1)}
                    disabled={
                      sectionIndex === sections.length - 1 ||
                      saving ||
                      resetting
                    }
                    aria-label={t("settings.checklist.moveSectionDown")}
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </Accordion>
        </CardContent>
      </Card>

      {giaSignatoriesCard}
      {liquidationSignatoryCard}
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {t("settings.checklist.title")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("settings.checklist.description")}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
        </div>
        {content}
      </div>
    );
  }

  return (
    <PageLayout
      header={{
        title: t("settings.checklist.title"),
        description: t("settings.checklist.description"),
        breadcrumbs: [
          { label: t("dashboard.title"), href: "/dashboard" },
          { label: t("settings.checklist.title") },
        ],
        actions,
      }}
    >
      {content}
    </PageLayout>
  );
}
