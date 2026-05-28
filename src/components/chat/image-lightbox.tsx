"use client";

import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { X, ZoomIn, ZoomOut, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";

interface ImageLightboxProps {
  src: string;
  alt: string;
  className?: string;
}

export function ImageLightbox({ src, alt, className }: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const scaleClass =
    scale === 3
      ? "scale-[3]"
      : scale === 2.5
        ? "scale-[2.5]"
        : scale === 2
          ? "scale-[2]"
          : scale === 1.5
            ? "scale-150"
            : "scale-100";

  const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.5, 3));
  const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.5, 1));
  const handleDownload = async () => {
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = alt || "image";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (e) {
      logger.error("Download failed", e);
      window.open(src, "_blank");
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <img
          src={src}
          alt={alt}
          className={`cursor-zoom-in transition-opacity hover:opacity-90 ${className}`}
        />
      </DialogTrigger>
      <DialogContent className="max-w-[90vw] max-h-[90vh] p-0 border-none bg-black/90 text-white overflow-hidden flex flex-col items-center justify-center">
        <div className="absolute top-2 right-2 flex gap-2 z-50">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleZoomIn}
            className="text-white hover:bg-white/20"
          >
            <ZoomIn className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleZoomOut}
            className="text-white hover:bg-white/20"
          >
            <ZoomOut className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="text-white hover:bg-white/20"
          >
            <Download className="h-5 w-5" />
          </Button>
          {/* Close is handled by Dialog overlay usually, but explicit close is nice */}
        </div>

        <div className="w-full h-full flex items-center justify-center overflow-auto p-4">
          <img
            src={src}
            alt={alt}
            className={`max-w-full max-h-[85vh] object-contain transition-transform duration-200 ease-in-out ${scaleClass}`}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
