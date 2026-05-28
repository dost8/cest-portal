import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const FOUR_PS_REPORT_TTL = 5 * 60 * 1000;

export interface FourPsQuarterReference {
  id: number;
  quarter: string;
  year: number;
  label: string;
}

export interface FourPsEntryData {
  id: number;
  agency: string;
  program: string;
  interventionType: string;
  location: string;
  dateConducted: string;
  beneficiariesServed: number;
  graduatingExitedServed: number | null;
}

export interface FourPsEngagementData {
  id: number;
  activityName: string;
  objectiveDateVenue: string | null;
  issuesConcerns: string | null;
  actionsTaken: string | null;
}

export interface FourPsQuarterData {
  quarter: string;
  year: number;
  quarterId: number;
  label: string;
  entries: FourPsEntryData[];
  engagements: FourPsEngagementData[];
}

export async function getFourPsQuarterData(
  quarter: FourPsQuarterReference,
): Promise<FourPsQuarterData> {
  return dbCache.get(
    `qr:fourPs:quarter:${quarter.id}`,
    async () => {
      const [entries, engagements] = await Promise.all([
        prisma.qrFourPsEntry.findMany({
          where: { quarterId: quarter.id },
          select: {
            id: true,
            agency: true,
            program: true,
            interventionType: true,
            location: true,
            dateConducted: true,
            beneficiariesServed: true,
            graduatingExitedServed: true,
          },
          orderBy: { id: "asc" },
        }),
        prisma.qrFourPsEngagement.findMany({
          where: { quarterId: quarter.id },
          select: {
            id: true,
            activityName: true,
            objectiveDateVenue: true,
            issuesConcerns: true,
            actionsTaken: true,
          },
          orderBy: { id: "asc" },
        }),
      ]);

      return {
        quarter: quarter.quarter,
        year: quarter.year,
        quarterId: quarter.id,
        label: quarter.label,
        entries,
        engagements,
      };
    },
    FOUR_PS_REPORT_TTL,
  );
}
