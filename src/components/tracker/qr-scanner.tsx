"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import jsQR from "jsqr";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Camera, X, Loader2, FlipHorizontal } from "lucide-react";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

interface QrScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onClose?: () => void;
  mode?: "modal" | "embedded";
}

export function QrScanner({
  onScanSuccess,
  onClose,
  mode = "modal",
}: QrScannerProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [useFrontCamera, setUseFrontCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    setIsScanning(false);
  }, []);

  const scanQRCode = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    if (!context) return;

    const scan = () => {
      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        const imageData = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert",
        });

        if (code) {
          onScanSuccess(code.data);
          stopCamera();
          return;
        }
      }

      animationRef.current = requestAnimationFrame(scan);
    };

    scan();
  }, [onScanSuccess, stopCamera]);

  useEffect(() => {
    let isCancelled = false;

    const startCamera = async () => {
      try {
        setError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: useFrontCamera ? "user" : "environment" },
        });

        if (isCancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (!isCancelled) {
            setIsScanning(true);
            scanQRCode();
          }
        }
      } catch (err) {
        if (!isCancelled) {
          logger.error("Error accessing camera:", err);
          setError(t("tracker.scanner.cameraError"));
          setIsScanning(false);
        }
      }
    };

    void startCamera();
    return () => {
      isCancelled = true;
      stopCamera();
    };
  }, [scanQRCode, stopCamera, useFrontCamera]);

  const handleClose = () => {
    stopCamera();
    onClose?.();
  };

  const toggleCamera = () => {
    stopCamera();
    setUseFrontCamera((current) => !current);
  };

  const content = (
    <Card
      className={
        mode === "modal"
          ? "w-full max-w-md"
          : "w-full border-0 shadow-none bg-transparent"
      }
    >
      <CardContent className={mode === "modal" ? "pt-3 pb-4 px-4" : "p-0"}>
        <div className="space-y-2">
          {mode === "modal" && (
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {t("tracker.scanner.title")}
              </h3>
              {onClose && (
                <Button variant="ghost" size="icon" onClick={handleClose}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          {error ? (
            <div className="text-center py-8">
              <Camera className="h-12 w-12 mx-auto text-red-400 mb-3" />
              <p className="text-sm text-red-600">{error}</p>
              {mode === "modal" && (
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={handleClose}
                >
                  {t("tracker.actions.close")}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg overflow-hidden border-2 border-blue-500 bg-black relative">
                <video
                  ref={videoRef}
                  className={`w-full h-auto ${mode === "modal" ? "max-h-[400px]" : "max-h-[70vh]"} ${useFrontCamera ? "-scale-x-100" : ""}`}
                  playsInline
                  muted
                />
                <canvas ref={canvasRef} className="hidden" />
                {!isScanning && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-white" />
                  </div>
                )}
              </div>
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleCamera}
                  className="gap-2 bg-black/50 text-white border-white/20 hover:bg-black/70 hover:text-white"
                >
                  <FlipHorizontal className="h-4 w-4" />
                  {useFrontCamera
                    ? t("tracker.scanner.switchToBack")
                    : t("tracker.scanner.switchToFront")}
                </Button>
              </div>
              {mode === "modal" && (
                <p className="text-xs text-center text-muted-foreground">
                  {t("tracker.scanner.instructions")}
                </p>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  if (mode === "embedded") {
    return content;
  }

  const overlay = (
    <div className="fixed inset-0 bg-black/80 z-[9999] flex items-center justify-center p-4">
      {content}
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(overlay, document.body);
}
