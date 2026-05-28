export interface ParsedTrackerQr {
  documentNo: string;
  shouldOpenUpdate: boolean;
  updateToken?: string | null;
}

export function parseTrackerQrPayload(payload: string): ParsedTrackerQr | null {
  const rawValue = payload.trim();
  if (!rawValue) return null;

  try {
    const url = rawValue.startsWith("/")
      ? new URL(rawValue, "http://local")
      : new URL(rawValue);
    const docParam = url.searchParams.get("doc");
    const updateToken = url.searchParams.get("t");
    const shouldOpenUpdate =
      url.searchParams.get("scan") === "1" ||
      url.searchParams.get("scan") === "true" ||
      url.pathname.startsWith("/tracker/scan");

    if (docParam?.trim()) {
      return {
        documentNo: docParam.trim(),
        shouldOpenUpdate,
        updateToken,
      };
    }

    const trackMatch = url.pathname.match(/^\/track\/([^/?#]+)/);
    if (trackMatch?.[1]) {
      return {
        documentNo: decodeURIComponent(trackMatch[1]).trim(),
        shouldOpenUpdate,
        updateToken,
      };
    }

    const trackerMatch = url.pathname.match(/^\/tracker\/([^/?#]+)/);
    if (
      trackerMatch?.[1] &&
      trackerMatch[1] !== "scan" &&
      trackerMatch[1] !== "qr-scan"
    ) {
      return {
        documentNo: decodeURIComponent(trackerMatch[1]).trim(),
        shouldOpenUpdate,
        updateToken,
      };
    }
  } catch {
    // Not a URL; use the raw scanned tracking code below.
  }

  return {
    documentNo: rawValue,
    shouldOpenUpdate: false,
    updateToken: null,
  };
}
