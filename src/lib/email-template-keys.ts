import {
  emailTemplateLabels,
  type EmailTemplateType,
} from "@/lib/email-templates";

export const CONFIGURABLE_EMAIL_TEMPLATE_TYPES = (
  Object.keys(emailTemplateLabels) as EmailTemplateType[]
).filter((type) => type !== "TEST");

export function getEmailTemplateSubjectSettingKey(type: EmailTemplateType) {
  return `EMAIL_TEMPLATE_${type}_SUBJECT`;
}

export function getEmailTemplateBodySettingKey(type: EmailTemplateType) {
  return `EMAIL_TEMPLATE_${type}_BODY`;
}

export const EMAIL_TEMPLATE_CONTENT_SETTING_KEYS =
  CONFIGURABLE_EMAIL_TEMPLATE_TYPES.flatMap((type) => [
    getEmailTemplateSubjectSettingKey(type),
    getEmailTemplateBodySettingKey(type),
  ]);
