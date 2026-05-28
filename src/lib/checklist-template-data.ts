import {
  PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY,
  normalizeProjectRequirementSections,
  projectRequirementSections,
  type ProjectRequirementSection,
} from "@/config/checklist-templates";
import {
  clearSystemSettingOverrides,
  getSystemSettingValue,
  upsertSystemSettings,
} from "@/lib/system-settings";

export async function getProjectRequirementSections(): Promise<
  ProjectRequirementSection[]
> {
  const rawTemplate = await getSystemSettingValue(
    PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY,
  );
  if (!rawTemplate.trim()) return projectRequirementSections;

  try {
    return normalizeProjectRequirementSections(JSON.parse(rawTemplate));
  } catch {
    return projectRequirementSections;
  }
}

export async function saveProjectRequirementSections(
  sections: ProjectRequirementSection[],
  updatedBy?: string | null,
): Promise<ProjectRequirementSection[]> {
  const normalizedSections = normalizeProjectRequirementSections(sections);

  await upsertSystemSettings(
    {
      [PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY]:
        JSON.stringify(normalizedSections),
    },
    updatedBy,
  );

  return normalizedSections;
}

export async function resetProjectRequirementSections(): Promise<
  ProjectRequirementSection[]
> {
  await clearSystemSettingOverrides([PROJECT_REQUIREMENT_TEMPLATE_SETTING_KEY]);
  return projectRequirementSections;
}
