import { dbCache } from "@/lib/db-cache";
import { prisma } from "@/lib/prisma";

const EPAHP_REPORT_TTL = 5 * 60 * 1000;

export interface EpahpQuarterReference {
  id: number;
  quarter: string;
  year: number;
  label: string;
}

export interface EpahpCboData {
  id: number;
  cboNumber: number;
  cboName: string | null;
  members: number;
  areaAddress: string | null;
  trainingTitle: string | null;
  amount: string;
  status: string | null;
  challenge: string | null;
  waysForward: string | null;
}

export interface EpahpProgramData {
  id: number;
  demandClusterProgram: string;
  targetDescription: string;
  cbos: EpahpCboData[];
}

export interface EpahpQuarterData {
  quarter: string;
  year: number;
  quarterId: number;
  label: string;
  programs: EpahpProgramData[];
}

export async function getEpahpQuarterData(
  quarter: EpahpQuarterReference,
): Promise<EpahpQuarterData> {
  return dbCache.get(
    `qr:epahp:quarter:${quarter.id}`,
    async () => {
      const [programs, entries] = await Promise.all([
        prisma.qrEpahpProgram.findMany({
          select: {
            id: true,
            demandClusterProgram: true,
            targetDescription: true,
          },
          orderBy: { id: "asc" },
        }),
        prisma.qrEpahpEntry.findMany({
          where: { quarterId: quarter.id },
          select: {
            id: true,
            programId: true,
            cboNumber: true,
            cboName: true,
            members: true,
            areaAddress: true,
            trainingTitle: true,
            amount: true,
            status: true,
            challenge: true,
            waysForward: true,
          },
          orderBy: [{ programId: "asc" }, { cboNumber: "asc" }],
        }),
      ]);

      const cbosByProgram = new Map<number, EpahpCboData[]>();
      for (const entry of entries) {
        const cbos = cbosByProgram.get(entry.programId) ?? [];
        cbos.push({
          id: entry.id,
          cboNumber: entry.cboNumber,
          cboName: entry.cboName,
          members: entry.members,
          areaAddress: entry.areaAddress,
          trainingTitle: entry.trainingTitle,
          amount: entry.amount,
          status: entry.status,
          challenge: entry.challenge,
          waysForward: entry.waysForward,
        });
        cbosByProgram.set(entry.programId, cbos);
      }

      return {
        quarter: quarter.quarter,
        year: quarter.year,
        quarterId: quarter.id,
        label: quarter.label,
        programs: programs.map((program) => ({
          id: program.id,
          demandClusterProgram: program.demandClusterProgram,
          targetDescription: program.targetDescription,
          cbos: cbosByProgram.get(program.id) ?? [],
        })),
      };
    },
    EPAHP_REPORT_TTL,
  );
}
