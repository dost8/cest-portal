import { UseFormReturn } from "react-hook-form";
import { ProjectFormData, donationStatuses } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calculator } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { translateProjectStatus } from "@/lib/project-i18n";

interface StepFundingProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepFunding({ form }: StepFundingProps) {
  const { register, setValue, watch, getValues } = form;
  const { t } = useTranslation();

  const calculateTotalFunding = () => {
    const values = getValues();
    const total =
      Number(values.dostFunding || 0) +
      Number(values.counterpartFunding || 0) +
      Number(values.secondaryFunding || 0);
    setValue("totalFunding", total, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>3. {t("projects.step.funding")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="fundSource">{t("fundUtil.fundSource")} *</Label>
          <Input id="fundSource" {...register("fundSource")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dateOfFundRelease">
            {t("projects.field.dateOfFundRelease")}
          </Label>
          <Input
            id="dateOfFundRelease"
            type="date"
            {...register("dateOfFundRelease")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="checkLddapNo">
            {t("projects.field.checkLddapNo")}
          </Label>
          <Input id="checkLddapNo" {...register("checkLddapNo")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="amountDisbursed">
            {t("projects.field.amountDisbursedDost")}
          </Label>
          <Input
            id="amountDisbursed"
            type="number"
            step="0.01"
            {...register("amountDisbursed")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="internallyManaged">
            {t("projects.field.internallyManagedDost")}
          </Label>
          <Input
            id="internallyManaged"
            {...register("internallyManaged")}
            placeholder={t("projects.field.amountOrNaPlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="dostFunding">
            {t("projects.field.totalDostFundingPhp")} *
          </Label>
          <Input
            id="dostFunding"
            type="number"
            step="0.01"
            {...register("dostFunding")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="counterpartFundingSource">
            {t("projects.field.counterpartFundingSource")}
          </Label>
          <Input
            id="counterpartFundingSource"
            {...register("counterpartFundingSource")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="counterpartFunding">
            {t("projects.field.counterpartFundingAmountPhp")}
          </Label>
          <Input
            id="counterpartFunding"
            type="number"
            step="0.01"
            {...register("counterpartFunding")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryFundingSource">
            {t("projects.field.secondaryFundingSource")}
          </Label>
          <Input
            id="secondaryFundingSource"
            {...register("secondaryFundingSource")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="secondaryFunding">
            {t("projects.field.secondaryFundingAmountPhp")}
          </Label>
          <Input
            id="secondaryFunding"
            type="number"
            step="0.01"
            {...register("secondaryFunding")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="totalFunding">
            {t("projects.field.totalProjectFundingPhp")} *
          </Label>
          <div className="flex gap-1">
            <Input
              id="totalFunding"
              type="number"
              step="0.01"
              {...register("totalFunding")}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={calculateTotalFunding}
              aria-label={t("projects.field.calculateTotalFunding")}
            >
              <Calculator className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="driveLink">
            {t("projects.field.linkScannedDocuments")}
          </Label>
          <Input
            id="driveLink"
            {...register("driveLink")}
            placeholder={t("projects.field.scannedDocumentPlaceholder")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="utilizationRate">
            {t("projects.field.utilizationRate")}
          </Label>
          <Input
            id="utilizationRate"
            type="number"
            step="0.01"
            {...register("utilizationRate")}
          />
        </div>
        <div className="space-y-2">
          <Label>{t("projects.donationStatus")}</Label>
          <Select
            defaultValue={watch("donationStatus") ?? undefined}
            onValueChange={(v) => setValue("donationStatus", v as any)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {donationStatuses.map((s) => (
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
