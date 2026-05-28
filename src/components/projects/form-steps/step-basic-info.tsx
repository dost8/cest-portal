import { UseFormReturn } from "react-hook-form";
import {
  ProjectFormData,
  provinces,
  projectStatuses,
  provinceLabels,
} from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  projectTypeCategories,
  type ProjectTypeCode,
} from "@/config/checklist-templates";
import { useTranslation } from "@/hooks/use-translation";
import {
  translateProjectStatus,
  translateProjectType,
} from "@/lib/project-i18n";

interface StepBasicInfoProps {
  form: UseFormReturn<ProjectFormData>;
  mode: "create" | "edit";
  suggestCestCode: () => void;
}

export function StepBasicInfo({
  form,
  mode,
  suggestCestCode,
}: StepBasicInfoProps) {
  const { register, setValue, watch } = form;
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>1. {t("projects.step.basicInformation")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="cestCode">{t("projects.field.cestCode")} *</Label>
          <div className="flex gap-1">
            <Input
              id="cestCode"
              {...register("cestCode")}
              placeholder={t("projects.field.enterCestCode")}
            />
            {mode === "create" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={suggestCestCode}
              >
                {t("projects.field.auto")}
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="title">{t("projects.field.projectTitle")} *</Label>
          <Input
            id="title"
            {...register("title")}
            placeholder={t("projects.field.enterProjectTitle")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectType">{t("projects.field.projectType")}</Label>
          <Select
            defaultValue={watch("projectType") ?? undefined}
            onValueChange={(v) =>
              setValue("projectType", v as ProjectTypeCode, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          >
            <SelectTrigger id="projectType">
              <SelectValue
                placeholder={t("projects.field.selectProjectType")}
              />
            </SelectTrigger>
            <SelectContent>
              {projectTypeCategories.map((type) => (
                <SelectItem key={type.code} value={type.code}>
                  {type.code}. {translateProjectType(type.code, type.label, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="year">{t("projects.year")} *</Label>
          <Input id="year" type="number" {...register("year")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="province">{t("projects.province")} *</Label>
          <Select
            defaultValue={watch("province") ?? undefined}
            onValueChange={(v) => setValue("province", v as any)}
          >
            <SelectTrigger id="province">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {provinces.map((p) => (
                <SelectItem key={p} value={p}>
                  {provinceLabels[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">{t("common.status")} *</Label>
          <Select
            defaultValue={watch("status") ?? undefined}
            onValueChange={(v) => setValue("status", v as any)}
          >
            <SelectTrigger id="status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projectStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {translateProjectStatus(s, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="implementingAgency">
            {t("projects.field.implementingAgency")} *
          </Label>
          <Input id="implementingAgency" {...register("implementingAgency")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectLeader">
            {t("projects.field.projectLeader")} *
          </Label>
          <Input id="projectLeader" {...register("projectLeader")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectLeaderEmail">
            {t("projects.field.leaderEmail")}
          </Label>
          <Input
            id="projectLeaderEmail"
            type="email"
            {...register("projectLeaderEmail")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectLeaderMobile">
            {t("projects.field.leaderMobile")}
          </Label>
          <Input
            id="projectLeaderMobile"
            {...register("projectLeaderMobile")}
            placeholder={t("projects.field.leaderMobilePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryImplementingAgency">
            {t("projects.field.secondaryImplementingAgency")}
          </Label>
          <Input
            id="secondaryImplementingAgency"
            {...register("secondaryImplementingAgency")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryProjectLeader">
            {t("projects.field.secondaryProjectLeader")}
          </Label>
          <Input
            id="secondaryProjectLeader"
            {...register("secondaryProjectLeader")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryProjectLeaderEmail">
            {t("projects.field.secondaryLeaderEmail")}
          </Label>
          <Input
            id="secondaryProjectLeaderEmail"
            type="email"
            {...register("secondaryProjectLeaderEmail")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryProjectLeaderMobile">
            {t("projects.field.secondaryLeaderMobile")}
          </Label>
          <Input
            id="secondaryProjectLeaderMobile"
            {...register("secondaryProjectLeaderMobile")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="agencyContactPerson">
            {t("projects.field.agencyContactPerson")}
          </Label>
          <Input
            id="agencyContactPerson"
            {...register("agencyContactPerson")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="agencyEmail">{t("projects.field.agencyEmail")}</Label>
          <Input id="agencyEmail" type="email" {...register("agencyEmail")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="agencyMobile">
            {t("projects.field.agencyMobile")}
          </Label>
          <Input id="agencyMobile" {...register("agencyMobile")} />
        </div>
      </CardContent>
    </Card>
  );
}
