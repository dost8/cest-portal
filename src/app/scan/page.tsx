"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/tracker/qr-scanner";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";

export default function ScanPage() {
  const router = useRouter();
  const [scanned, setScanned] = useState(false);

  const handleScan = (decodedText: string) => {
    if (scanned) return;
    setScanned(true);

    const parsed = parseTrackerQrPayload(decodedText);
    if (parsed?.documentNo) {
      const params = new URLSearchParams();
      if (parsed.shouldOpenUpdate) params.set("scan", "1");
      if (parsed.updateToken) params.set("t", parsed.updateToken);
      const query = params.toString();
      router.push(
        `/track/${encodeURIComponent(parsed.documentNo)}${query ? `?${query}` : ""}`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col">
      <div className="p-4 flex items-center justify-between text-white bg-black/50 absolute top-0 left-0 right-0 z-10">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
          className="text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-lg font-semibold">Scan QR Code</h1>
        <div className="w-10"></div> {/* Spacer */}
      </div>

      <div className="flex-1 relative">
        <QrScanner
          onScanSuccess={handleScan}
          mode="embedded"
          // No onClose needed here as it's full page
        />
      </div>
    </div>
  );
}
