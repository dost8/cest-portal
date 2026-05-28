import { useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { ProjectFormData } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Plus, X } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";

interface StepTechnologyProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepTechnology({ form }: StepTechnologyProps) {
  const { register, setValue, watch } = form;
  const { t } = useTranslation();
  const [techInput, setTechInput] = useState("");

  const addTech = () => {
    if (!techInput.trim()) return;
    const current = watch("technologyDeployed") || [];
    if (!current.includes(techInput.trim())) {
      setValue("technologyDeployed", [...current, techInput.trim()], {
        shouldDirty: true,
      });
    }
    setTechInput("");
  };

  const removeTech = (tech: string) => {
    const current = watch("technologyDeployed") || [];
    setValue(
      "technologyDeployed",
      current.filter((t: string) => t !== tech),
      { shouldDirty: true },
    );
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>5. {t("projects.step.technologyEntryPoints")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("projects.field.technologiesDeployed")}</Label>
              <div className="flex gap-1">
                <Input
                  placeholder={t("projects.field.technologyPlaceholder")}
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTech();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={addTech}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1">
                {(watch("technologyDeployed") || []).map((tech: string) => (
                  <span
                    key={tech}
                    className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium"
                  >
                    {tech}
                    <button
                      type="button"
                      onClick={() => removeTech(tech)}
                      className="hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="noOfTechnologiesDeployed">
                {t("projects.field.noOfTechnologiesDeployed")}
              </Label>
              <Input
                id="noOfTechnologiesDeployed"
                type="number"
                {...register("noOfTechnologiesDeployed")}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="specificTechDeployed">
              {t("projects.field.specificTechnologiesDeployed")}
            </Label>
            <RichTextEditor
              value={watch("specificTechDeployed")}
              onChange={(v) =>
                setValue("specificTechDeployed", v, { shouldDirty: true })
              }
              placeholder={t("projects.field.specificTechPlaceholder")}
              rows={2}
            />
          </div>
          <div className="space-y-3">
            <Label>{t("projects.field.cestEntryPoints")}</Label>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("cestHealth")}
                  className="rounded border-gray-300"
                />
                {t("projects.field.healthNutrition")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("cestEconomic")}
                  className="rounded border-gray-300"
                />
                {t("projects.field.economicDevelopment")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("cestDrrm")}
                  className="rounded border-gray-300"
                />
                {t("projects.field.drrmCca")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("cestEnvironmental")}
                  className="rounded border-gray-300"
                />
                {t("projects.field.environmental")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("cestHrd")}
                  className="rounded border-gray-300"
                />
                {t("projects.field.hrd")}
              </label>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trainingToBeConducted">
              {t("projects.field.trainingToBeConducted")}
            </Label>
            <Input
              id="trainingToBeConducted"
              {...register("trainingToBeConducted")}
              placeholder={t("projects.field.trainingPlaceholder")}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("projects.step.economicInterventions")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="incomeBefore">
              {t("projects.field.incomeBefore")}
            </Label>
            <Input
              id="incomeBefore"
              type="number"
              step="0.01"
              {...register("incomeBefore")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="incomeAfter">
              {t("projects.field.incomeAfterAnnual")}
            </Label>
            <Input
              id="incomeAfter"
              type="number"
              step="0.01"
              {...register("incomeAfter")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="incomeChangePercent">
              {t("projects.field.incomeChangePercent")}
            </Label>
            <Input
              id="incomeChangePercent"
              type="number"
              step="0.01"
              {...register("incomeChangePercent")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="productionBefore">
              {t("projects.field.productionBefore")}
            </Label>
            <Input
              id="productionBefore"
              type="number"
              step="0.01"
              {...register("productionBefore")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="productionAfter">
              {t("projects.field.productionAfterAnnual")}
            </Label>
            <Input
              id="productionAfter"
              type="number"
              step="0.01"
              {...register("productionAfter")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="productionChangePercent">
              {t("projects.field.productionChangePercent")}
            </Label>
            <Input
              id="productionChangePercent"
              type="number"
              step="0.01"
              {...register("productionChangePercent")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="employmentBefore">
              {t("projects.field.employmentBefore")}
            </Label>
            <Input
              id="employmentBefore"
              type="number"
              {...register("employmentBefore")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="employmentAfter">
              {t("projects.field.employmentAfterAnnual")}
            </Label>
            <Input
              id="employmentAfter"
              type="number"
              {...register("employmentAfter")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="employmentChangePercent">
              {t("projects.field.employmentChangePercent")}
            </Label>
            <Input
              id="employmentChangePercent"
              type="number"
              step="0.01"
              {...register("employmentChangePercent")}
            />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
