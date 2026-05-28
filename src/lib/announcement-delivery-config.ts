import { cache } from "react";
import { dbCache } from "@/lib/db-cache";
import { emailService } from "@/lib/email";

export interface AnnouncementDeliveryConfigStatus {
  emailReady: boolean;
  emailMessage: string | null;
}

const ANNOUNCEMENT_DELIVERY_CONFIG_TTL = 5 * 60 * 1000;

export const getAnnouncementDeliveryConfigStatus = cache(
  async (): Promise<AnnouncementDeliveryConfigStatus> => {
    return dbCache.get(
      "announcementDelivery:configStatus",
      async () => {
        let emailReady = false;
        let emailMessage: string | null = null;

        const smtpStatus = await emailService.getConfigurationStatus();
        if (!smtpStatus.configured) {
          emailMessage = `Email delivery is not configured: missing ${smtpStatus.missing.join(", ")}.`;
        } else {
          const smtpCheck = await emailService.testConnection();
          emailReady = smtpCheck.success;
          emailMessage = smtpCheck.success ? null : smtpCheck.message;
        }

        return {
          emailReady,
          emailMessage,
        };
      },
      ANNOUNCEMENT_DELIVERY_CONFIG_TTL,
    );
  },
);
