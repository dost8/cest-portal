import { UseFormReturn } from "react-hook-form";
import { ProjectFormData, geoTagMethods } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { useTranslation } from "@/hooks/use-translation";
import { translateGeoTagMethod } from "@/lib/project-i18n";

interface StepNarrativeProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepNarrative({ form }: StepNarrativeProps) {
  const { register, setValue, watch } = form;
  const { t } = useTranslation();

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>7. {t("projects.step.narrativeDocuments")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="space-y-2">
            <Label htmlFor="objectives">{t("projects.field.objectives")}</Label>
            <RichTextEditor
              value={watch("objectives")}
              onChange={(v) => setValue("objectives", v, { shouldDirty: true })}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="accomplishments">
              {t("projects.field.projectAccomplishments")}
            </Label>
            <Textarea
              id="accomplishments"
              {...register("accomplishments")}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="impactToLocality">
              {t("projects.field.impactToLocality")}
            </Label>
            <Textarea
              id="impactToLocality"
              {...register("impactToLocality")}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="remarks">{t("projects.field.remarks")}</Label>
            <Textarea id="remarks" {...register("remarks")} rows={3} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("projects.detail.geoLocation")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="latitude">{t("projects.field.latitude")}</Label>
            <Input
              id="latitude"
              type="number"
              step="any"
              {...register("latitude")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="longitude">{t("projects.field.longitude")}</Label>
            <Input
              id="longitude"
              type="number"
              step="any"
              {...register("longitude")}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("projects.field.geoTagMethod")}</Label>
            <Select
              defaultValue={watch("geoTagMethod") ?? undefined}
              onValueChange={(v) => setValue("geoTagMethod", v as any)}
            >
              <SelectTrigger>
                <SelectValue placeholder={t("projects.field.chooseMethod")} />
              </SelectTrigger>
              <SelectContent>
                {geoTagMethods.map((m) => (
                  <SelectItem key={m} value={m}>
                    {translateGeoTagMethod(m, t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="municipality">
              {t("projects.field.municipality")}
            </Label>
            <Input id="municipality" {...register("municipality")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="barangay">{t("projects.field.barangay")}</Label>
            <Input id="barangay" {...register("barangay")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="locationDescription">
              {t("projects.field.locationDescription")}
            </Label>
            <Input
              id="locationDescription"
              {...register("locationDescription")}
            />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
