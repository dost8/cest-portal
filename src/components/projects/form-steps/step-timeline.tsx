import { UseFormReturn } from "react-hook-form";
import { ProjectFormData, liquidationStatuses } from "@/lib/types";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { FlexibleDateInput } from "@/components/ui/flexible-date-input";
import { useTranslation } from "@/hooks/use-translation";
import { translateProjectStatus } from "@/lib/project-i18n";

interface StepTimelineProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepTimeline({ form }: StepTimelineProps) {
  const { setValue, watch } = form;
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>2. {t("projects.step.timelineStatus")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="projectStart">{t("projects.field.startDate")}</Label>
          <FlexibleDateInput
            id="projectStart"
            value={watch("projectStart")}
            onChange={(v) => setValue("projectStart", v, { shouldDirty: true })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="projectEnd">{t("projects.field.endDate")}</Label>
          <FlexibleDateInput
            id="projectEnd"
            value={watch("projectEnd")}
            onChange={(v) => setValue("projectEnd", v, { shouldDirty: true })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="extensionRealignment">
            {t("projects.field.extensionRealignmentSlash")}
          </Label>
          <RichTextEditor
            value={watch("extensionRealignment")}
            onChange={(v) =>
              setValue("extensionRealignment", v, { shouldDirty: true })
            }
            placeholder={t("projects.field.extensionPlaceholder")}
            rows={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="semestralDeadline">
            {t("projects.field.firstSemestralDeadline")}
          </Label>
          <FlexibleDateInput
            id="semestralDeadline"
            value={watch("semestralDeadline")}
            onChange={(v) =>
              setValue("semestralDeadline", v, { shouldDirty: true })
            }
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="semestralReportingDeadline">
            {t("projects.field.secondSemestralDeadline")}
          </Label>
          <FlexibleDateInput
            id="semestralReportingDeadline"
            value={watch("semestralReportingDeadline")}
            onChange={(v) =>
              setValue("semestralReportingDeadline", v, { shouldDirty: true })
            }
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="firstSemestralDeadline">
            {t("projects.field.firstSemestralReport")}
          </Label>
          <FlexibleDateInput
            id="firstSemestralDeadline"
            value={watch("firstSemestralDeadline")}
            onChange={(v) =>
              setValue("firstSemestralDeadline", v, { shouldDirty: true })
            }
            placeholder={t("projects.field.compliancePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondSemestralDeadline">
            {t("projects.field.secondSemestralReport")}
          </Label>
          <FlexibleDateInput
            id="secondSemestralDeadline"
            value={watch("secondSemestralDeadline")}
            onChange={(v) =>
              setValue("secondSemestralDeadline", v, { shouldDirty: true })
            }
            placeholder={t("projects.field.compliancePlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="firstSemestralReport">
            {t("projects.field.firstSemestralReportStatus")}
          </Label>
          <Select
            defaultValue={watch("firstSemestralReport") ?? undefined}
            onValueChange={(v) => setValue("firstSemestralReport", v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Complied">
                {t("projects.reportStatus.complied")}
              </SelectItem>
              <SelectItem value="No submission">
                {t("projects.reportStatus.noSubmission")}
              </SelectItem>
              <SelectItem value="Pending">
                {t("projects.reportStatus.pending")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondSemestralReport">
            {t("projects.field.secondSemestralReportStatus")}
          </Label>
          <Select
            defaultValue={watch("secondSemestralReport") ?? undefined}
            onValueChange={(v) => setValue("secondSemestralReport", v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Complied">
                {t("projects.reportStatus.complied")}
              </SelectItem>
              <SelectItem value="No submission">
                {t("projects.reportStatus.noSubmission")}
              </SelectItem>
              <SelectItem value="Pending">
                {t("projects.reportStatus.pending")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="liquidationDueDate">
            {t("projects.field.dueForLiquidation")}
          </Label>
          <FlexibleDateInput
            id="liquidationDueDate"
            value={watch("liquidationDueDate")}
            onChange={(v) =>
              setValue("liquidationDueDate", v, { shouldDirty: true })
            }
          />
        </div>
        <div className="space-y-2">
          <Label>{t("liquidation.status")}</Label>
          <Select
            defaultValue={watch("liquidationStatus") ?? undefined}
            onValueChange={(v) => setValue("liquidationStatus", v as any)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {liquidationStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {translateProjectStatus(s, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
