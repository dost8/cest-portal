/** Qr scan Page Component */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { QrScanner } from "@/components/tracker/qr-scanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Camera } from "lucide-react";
import Link from "next/link";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";

export default function QrScanPage() {
  const router = useRouter();
  const [showScanner, setShowScanner] = useState(false);

  const handleScanSuccess = (decodedText: string) => {
    const parsed = parseTrackerQrPayload(decodedText);
    if (parsed?.documentNo) {
      const params = new URLSearchParams({ scan: "1" });
      if (parsed.updateToken) params.set("t", parsed.updateToken);
      router.push(
        `/track/${encodeURIComponent(parsed.documentNo)}?${params.toString()}`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-md mx-auto space-y-4 pt-4">
        <div className="flex items-center gap-4">
          <Link href="/tracker">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Scan QR Code</h1>
            <p className="text-muted-foreground text-sm">
              Scan document QR code to update status
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5" />
              Camera Scanner
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Click the button below to activate your camera and scan the QR
              code on the document.
            </p>
            <Button
              className="w-full h-12"
              onClick={() => setShowScanner(true)}
            >
              <Camera className="h-4 w-4 mr-2" />
              Start Camera Scanner
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground space-y-2">
              <p className="font-medium text-foreground">Instructions:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Click "Start Camera Scanner"</li>
                <li>Allow camera access when prompted</li>
                <li>Position the QR code within the frame</li>
                <li>Wait for automatic detection</li>
                <li>Fill in the status update form</li>
              </ol>
            </div>
          </CardContent>
        </Card>
      </div>

      {showScanner && (
        <QrScanner
          onScanSuccess={handleScanSuccess}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}
