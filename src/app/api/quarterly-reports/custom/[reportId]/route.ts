import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { Permissions } from "@/config/permissions";
import { invalidateQuarterlyReportCache } from "@/lib/db-cache";
import {
  getCustomReportDefinitions,
  getCustomReportEntries,
  saveCustomReportEntries,
  type CustomReportDefinition,
} from "@/lib/quarterly-report-config";
import { noStoreJson } from "@/lib/report-security";
import {
  logQuarterlyReportMutation,
  normalizeEntryId,
  normalizePositiveInt,
  normalizeQuarter,
  normalizeReportYear,
  normalizeRequiredReportText,
  requireQuarterlyReportAccess,
} from "@/lib/quarterly-report-security";
import { sanitizeId } from "@/lib/sanitize";

function cleanEntryValues(definition: CustomReportDefinition, body: unknown) {
  const source =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const valuesSource =
    source.values && typeof source.values === "object"
      ? (source.values as Record<string, unknown>)
      : {};

  const values: Record<string, string | number> = {};
  for (const field of definition.fields) {
    const value = valuesSource[field.id];
    if (field.type === "number") {
      values[field.id] = normalizePositiveInt(value);
    } else {
      values[field.id] = normalizeRequiredReportText(
        value,
        field.type === "textarea" ? 2000 : 500,
      );
    }
  }

  return {
    quarter: normalizeQuarter(source.quarter),
    year: normalizeReportYear(source.year),
    entryId: normalizeEntryId(source.entryId),
    values,
  };
}

async function getDefinition(reportId: string) {
  const definitions = await getCustomReportDefinitions();
  return definitions.find((definition) => definition.id === reportId);
}

export async function GET(
  req: NextRequest,
  props: { params: Promise<{ reportId: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_VIEW,
  );
  if (access.error) return access.error;

  const params = await props.params;
  const reportId = sanitizeId(params.reportId);
  const definition = await getDefinition(reportId);
  if (!definition) {
    return noStoreJson({ error: "Custom report not found" }, { status: 404 });
  }

  const quarter = normalizeQuarter(req.nextUrl.searchParams.get("quarter"));
  const year = normalizeReportYear(req.nextUrl.searchParams.get("year"));
  if (!quarter || !year) {
    return noStoreJson(
      { error: "quarter and year are required" },
      { status: 400 },
    );
  }

  const entries = (await getCustomReportEntries()).filter(
    (entry) =>
      entry.reportId === definition.id &&
      entry.quarter === quarter &&
      entry.year === year,
  );

  return noStoreJson({ definition, entries });
}

export async function POST(
  req: NextRequest,
  props: { params: Promise<{ reportId: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const params = await props.params;
  const reportId = sanitizeId(params.reportId);
  const definition = await getDefinition(reportId);
  if (!definition) {
    return noStoreJson({ error: "Custom report not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const payload = cleanEntryValues(definition, body);
  if (!payload.quarter || !payload.year) {
    return noStoreJson(
      { error: "quarter and year are required" },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const entries = await getCustomReportEntries();
  const entry = {
    id: randomUUID(),
    reportId: definition.id,
    quarter: payload.quarter,
    year: payload.year,
    values: payload.values,
    createdAt: now,
    updatedAt: now,
  };

  await saveCustomReportEntries([...entries, entry], access.session.user.email);
  invalidateQuarterlyReportCache("custom");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_CUSTOM_REPORT_ENTRY_CREATE",
    "quarterly-report",
    entry.id,
    {
      reportId: definition.id,
      quarter: payload.quarter,
      year: payload.year,
    },
  );
  return noStoreJson(entry);
}

export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ reportId: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const params = await props.params;
  const reportId = sanitizeId(params.reportId);
  const definition = await getDefinition(reportId);
  if (!definition) {
    return noStoreJson({ error: "Custom report not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const payload = cleanEntryValues(definition, body);
  if (!payload.entryId) {
    return noStoreJson({ error: "entryId is required" }, { status: 400 });
  }

  const entries = await getCustomReportEntries();
  let updated = false;
  const now = new Date().toISOString();
  const nextEntries = entries.map((entry) => {
    if (entry.id !== payload.entryId || entry.reportId !== definition.id)
      return entry;
    updated = true;
    return {
      ...entry,
      values: payload.values,
      updatedAt: now,
    };
  });

  if (!updated) {
    return noStoreJson({ error: "Entry not found" }, { status: 404 });
  }

  await saveCustomReportEntries(nextEntries, access.session.user.email);
  invalidateQuarterlyReportCache("custom");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_CUSTOM_REPORT_ENTRY_UPDATE",
    "quarterly-report",
    payload.entryId,
    {
      reportId: definition.id,
    },
  );
  return noStoreJson(nextEntries.find((entry) => entry.id === payload.entryId));
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ reportId: string }> },
) {
  const access = await requireQuarterlyReportAccess(
    req,
    Permissions.REPORT_MANAGE,
    { fresh: true },
  );
  if (access.error) return access.error;

  const params = await props.params;
  const reportId = sanitizeId(params.reportId);
  const definition = await getDefinition(reportId);
  if (!definition) {
    return noStoreJson({ error: "Custom report not found" }, { status: 404 });
  }

  const entryId = normalizeEntryId(req.nextUrl.searchParams.get("entryId"));
  if (!entryId) {
    return noStoreJson({ error: "entryId is required" }, { status: 400 });
  }

  const entries = await getCustomReportEntries();
  const nextEntries = entries.filter(
    (entry) => !(entry.id === entryId && entry.reportId === definition.id),
  );
  const deleted = entries.length !== nextEntries.length;

  await saveCustomReportEntries(nextEntries, access.session.user.email);
  invalidateQuarterlyReportCache("custom");
  await logQuarterlyReportMutation(
    req,
    access.session,
    "QUARTERLY_CUSTOM_REPORT_ENTRY_DELETE",
    "quarterly-report",
    entryId,
    {
      reportId: definition.id,
      deleted,
    },
  );
  return noStoreJson({ deleted });
}
