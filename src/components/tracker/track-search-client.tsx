"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, QrCode, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QrScanner } from "@/components/tracker/qr-scanner";
import { parseTrackerQrPayload } from "@/lib/tracker-qr";

interface TrackSearchClientProps {
  backHref: string;
  backLabel: string;
}

export function TrackSearchClient({
  backHref,
  backLabel,
}: TrackSearchClientProps) {
  const [code, setCode] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) {
      router.push(`/track/${encodeURIComponent(code.trim())}`);
    }
  };

  const handleScan = (decodedText: string) => {
    setShowScanner(false);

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
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/30 p-4 relative">
      <Button
        variant="ghost"
        onClick={() => router.push(backHref)}
        className="absolute top-4 left-4"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        {backLabel}
      </Button>

      <div className="mb-8 flex flex-col items-center">
        <div className="relative w-24 h-24 mb-4">
          <img
            src="/cest_logo.png"
            alt="CEST Logo"
            className="h-full w-full object-contain"
          />
        </div>
        <h1 className="text-center text-2xl font-bold">Document Tracking</h1>
        <p className="mt-2 max-w-md text-center text-sm text-muted-foreground">
          Search a tracking code or scan the QR tracking slip.
        </p>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-center">Track an Entry</CardTitle>
          <CardDescription className="text-center">
            Enter the tracking code or scan a QR code
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex gap-2 mb-4">
            <Input
              placeholder="Enter tracking code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="flex-1"
            />
            <Button type="submit">
              <Search className="w-4 h-4 mr-2" />
              Track
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">
                Or
              </span>
            </div>
          </div>

          <div className="mt-4 flex justify-center">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setShowScanner(true)}
            >
              <QrCode className="w-4 h-4 mr-2" />
              Scan QR Code
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="mt-8 text-center text-sm text-muted-foreground">
        <p>
          &copy; {new Date().getFullYear()} DOST Region VIII. All rights
          reserved.
        </p>
      </div>

      {showScanner && (
        <QrScanner
          onScanSuccess={handleScan}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
}
