import { UseFormReturn } from "react-hook-form";
import { ProjectFormData } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";

interface StepLiquidationProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepLiquidation({ form }: StepLiquidationProps) {
  const { register } = form;
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>6. {t("projects.step.liquidation")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="dateLiquidated">
            {t("projects.field.dateLiquidated")}
          </Label>
          <Input
            id="dateLiquidated"
            type="month"
            {...register("dateLiquidated")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="amountLiquidated">
            {t("projects.field.amountLiquidatedPhp")}
          </Label>
          <Input
            id="amountLiquidated"
            type="number"
            step="0.01"
            {...register("amountLiquidated")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="unexpendedBudget">
            {t("projects.field.unexpendedBudgetPhp")}
          </Label>
          <Input
            id="unexpendedBudget"
            type="number"
            step="0.01"
            {...register("unexpendedBudget")}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="utilizationOfFundsStatus">
            {t("projects.field.utilizationOfFunds")}
          </Label>
          <Input
            id="utilizationOfFundsStatus"
            {...register("utilizationOfFundsStatus")}
            placeholder={t("projects.field.utilizationFundsPlaceholder")}
          />
        </div>
      </CardContent>
    </Card>
  );
}
