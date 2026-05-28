import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

interface AuditLogEntry {
  userId: string;
  resourceType: string;
  resourceId: string;
  projectId?: string;
  action: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
}

interface AuditLogParams {
  userId: string;
  userName?: string | null;
  resourceType: string;
  resourceId: string;
  projectId?: string;
  action: "CREATE" | "UPDATE" | "DELETE";
  oldData?: Record<string, any>;
  newData?: Record<string, any>;
  fields?: string[];
}

export async function logAudit({
  userId,
  userName,
  resourceType,
  resourceId,
  projectId,
  action,
  oldData,
  newData,
  fields,
}: AuditLogParams) {
  try {
    const changes: Array<{
      field: string;
      oldValue: string | null;
      newValue: string | null;
    }> = [];

    if (oldData && newData) {
      const keys = fields || Object.keys(newData);

      for (const key of keys) {
        if (typeof oldData[key] === "object" && oldData[key] !== null) continue;

        const oldVal = oldData[key];
        const newVal = newData[key];

        if (oldVal !== newVal) {
          changes.push({
            field: key,
            oldValue:
              oldVal === undefined || oldVal === null ? null : String(oldVal),
            newValue:
              newVal === undefined || newVal === null ? null : String(newVal),
          });
        }
      }
    } else if (action === "CREATE") {
      changes.push({
        field: "ENTITY",
        oldValue: null,
        newValue: "CREATED",
      });
    } else if (action === "DELETE") {
      changes.push({
        field: "ENTITY",
        oldValue: "DELETED",
        newValue: null,
      });
    }

    if (changes.length > 0) {
      await prisma.auditLog.createMany({
        data: changes.map((change) => ({
          userId,
          userName: userName ?? null,
          resourceType,
          resourceId,
          projectId:
            projectId || (resourceType === "project" ? resourceId : undefined),
          action,
          field: change.field,
          oldValue: change.oldValue,
          newValue: change.newValue,
        })),
      });
    }
  } catch (error) {
    logger.error("Failed to write audit log:", error);
  }
}
