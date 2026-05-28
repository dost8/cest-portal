import { NextRequest, NextResponse } from "next/server";
import {
  TrackingService,
  toPublicTrackingDocument,
} from "@/lib/tracking-service";
import { logger } from "@/lib/logger";

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ code: string }> },
) {
  const params = await props.params;
  try {
    const code = params.code;

    if (!code) {
      return NextResponse.json(
        { error: "Tracking code is required" },
        { status: 400 },
      );
    }

    const document = await TrackingService.getDocument(code);

    if (!document) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 },
      );
    }

    return NextResponse.json(toPublicTrackingDocument(document), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logger.error("Tracking API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
