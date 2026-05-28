import {
  TrackingService,
  toPublicTrackingDocument,
} from "@/lib/tracking-service";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LiveTrackingDisplay } from "@/components/tracker/live-tracking-display";
import { verifyPublicLogbookUpdateToken } from "@/lib/public-logbook-token";

export const metadata = {
  title: "Document Tracking",
};

export default async function TrackingResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ documentNo: string }>;
  searchParams?: Promise<{ scan?: string | string[]; t?: string | string[] }>;
}) {
  const { documentNo } = await params;
  const query = await searchParams;
  const scanParam = Array.isArray(query?.scan) ? query?.scan[0] : query?.scan;
  const tokenParam = Array.isArray(query?.t) ? query?.t[0] : query?.t;
  const document = await TrackingService.getDocument(documentNo);

  if (!document) {
    notFound();
  }

  const canUpdateFromPublicQr =
    (scanParam === "1" || scanParam === "true") &&
    (await verifyPublicLogbookUpdateToken(document.documentNo, tokenParam));

  // We need to serialize the data to pass it to the client component
  // Although Next.js can handle Dates, it's often safer to serialize explicitly if we encounter issues,
  // but for now let's pass it directly as the component handles Date | string.
  // However, to be 100% safe and match the interface expected by LiveTrackingDisplay which might receive string from JSON API:
  const publicDocument = toPublicTrackingDocument(document);
  const initialDocument = {
    ...publicDocument,
    trackingLogs: publicDocument.trackingLogs.map((log) => ({
      ...log,
      timestamp: log.timestamp.toISOString(),
    })),
    // serialized other dates if needed, but LiveTrackingDisplay only uses trackingLogs timestamp and logs.
  };

  return (
    <div className="relative min-h-screen bg-gray-50/50 px-4 pb-6 pt-20 sm:px-6 lg:px-8">
      <Link href="/track">
        <Button
          variant="ghost"
          className="absolute left-4 top-4 hover:bg-transparent hover:text-primary"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Search
        </Button>
      </Link>

      <div className="mx-auto max-w-6xl">
        <LiveTrackingDisplay
          initialDocument={initialDocument as any}
          autoOpenUpdate={canUpdateFromPublicQr}
          updateToken={canUpdateFromPublicQr ? tokenParam : undefined}
        />
      </div>
    </div>
  );
}
