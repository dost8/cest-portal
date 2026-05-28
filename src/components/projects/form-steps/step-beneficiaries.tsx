import { UseFormReturn } from "react-hook-form";
import { ProjectFormData } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";

interface StepBeneficiariesProps {
  form: UseFormReturn<ProjectFormData>;
}

export function StepBeneficiaries({ form }: StepBeneficiariesProps) {
  const { register } = form;
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>4. {t("projects.step.beneficiaries")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2 sm:col-span-2 lg:col-span-3">
            <Label htmlFor="nameOfGroupBeneficiaries">
              {t("projects.field.nameOfGroupBeneficiaries")}
            </Label>
            <Input
              id="nameOfGroupBeneficiaries"
              {...register("nameOfGroupBeneficiaries")}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isGIDA")}
              className="rounded border-gray-300"
            />
            {t("projects.field.gida")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isConflictArea")}
              className="rounded border-gray-300"
            />
            {t("projects.field.conflictArea")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isWomensOrg")}
              className="rounded border-gray-300"
            />
            {t("projects.field.womensOrg")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isIndigenousPeople")}
              className="rounded border-gray-300"
            />
            {t("projects.field.indigenousPeople")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              {...register("isMarginalizedCommunity")}
              className="rounded border-gray-300"
            />
            {t("projects.field.marginalized")}
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="noOfCommunities">
              {t("projects.field.noOfCommunities")}
            </Label>
            <Input
              id="noOfCommunities"
              type="number"
              {...register("noOfCommunities")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="noOfGroupBeneficiaries">
              {t("projects.field.noOfGroupBeneficiaries")}
            </Label>
            <Input
              id="noOfGroupBeneficiaries"
              type="number"
              {...register("noOfGroupBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="individualBeneficiariesMale">
              {t("projects.field.individualMale")}
            </Label>
            <Input
              id="individualBeneficiariesMale"
              type="number"
              {...register("individualBeneficiariesMale")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="individualBeneficiariesFemale">
              {t("projects.field.individualFemale")}
            </Label>
            <Input
              id="individualBeneficiariesFemale"
              type="number"
              {...register("individualBeneficiariesFemale")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="noOfIndividualBeneficiaries">
              {t("projects.field.individualTotal")}
            </Label>
            <Input
              id="noOfIndividualBeneficiaries"
              type="number"
              {...register("noOfIndividualBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pwdBeneficiaries">{t("projects.field.pwd")}</Label>
            <Input
              id="pwdBeneficiaries"
              type="number"
              {...register("pwdBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="seniorCitizenBeneficiaries">
              {t("projects.field.seniorCitizen")}
            </Label>
            <Input
              id="seniorCitizenBeneficiaries"
              type="number"
              {...register("seniorCitizenBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="farmerBeneficiaries">
              {t("projects.field.farmers")}
            </Label>
            <Input
              id="farmerBeneficiaries"
              type="number"
              {...register("farmerBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fisherfolkBeneficiaries">
              {t("projects.field.fisherfolk")}
            </Label>
            <Input
              id="fisherfolkBeneficiaries"
              type="number"
              {...register("fisherfolkBeneficiaries")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="personsDeprivedOfLiberty">
              {t("projects.field.personsDeprivedOfLiberty")}
            </Label>
            <Input
              id="personsDeprivedOfLiberty"
              type="number"
              {...register("personsDeprivedOfLiberty")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fourPsCount">
              {t("projects.field.fourPsCount")}
            </Label>
            <Input
              id="fourPsCount"
              type="number"
              {...register("fourPsCount")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="noOf4PsBeneficiaries">
              {t("projects.field.noOf4PsBeneficiaries")}
            </Label>
            <Input
              id="noOf4PsBeneficiaries"
              type="number"
              {...register("noOf4PsBeneficiaries")}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
