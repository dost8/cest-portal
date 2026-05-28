import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";

const REVERSE_GEO_TTL_MS = 10 * 60 * 1000;
const reverseGeoCache = new Map<
  string,
  {
    expiresAt: number;
    value: {
      displayName: string;
      municipality: string;
      barangay: string;
    };
  }
>();

function parseCoordinate(value: string | null) {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function cacheKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

function geoJson(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return geoJson({ message: "Unauthorized" }, 401);
  }

  if (
    !hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW) ||
    !hasPermission(session.user as any, Permissions.PROJECT_EDIT)
  ) {
    return geoJson({ message: "Forbidden" }, 403);
  }

  const { searchParams } = new URL(req.url);
  const lat = parseCoordinate(searchParams.get("lat"));
  const lng = parseCoordinate(searchParams.get("lng"));

  if (
    lat == null ||
    lng == null ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return geoJson({ message: "Invalid coordinates" }, 400);
  }

  const key = cacheKey(lat, lng);
  const cached = reverseGeoCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return geoJson({ ...cached.value, cached: true });
  }

  const upstreamUrl = new URL("https://nominatim.openstreetmap.org/reverse");
  upstreamUrl.searchParams.set("format", "json");
  upstreamUrl.searchParams.set("lat", String(lat));
  upstreamUrl.searchParams.set("lon", String(lng));
  upstreamUrl.searchParams.set("zoom", "16");
  upstreamUrl.searchParams.set("addressdetails", "1");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(upstreamUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "cest-portal/1.0",
        Accept: "application/json",
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      return geoJson({ message: "Reverse geocoding failed" }, 502);
    }

    const data = await response.json();
    const address = data.address ?? {};
    const value = {
      displayName:
        typeof data.display_name === "string" ? data.display_name : "",
      municipality:
        address.city ||
        address.town ||
        address.municipality ||
        address.city_district ||
        "",
      barangay:
        address.suburb || address.village || address.neighbourhood || "",
    };

    reverseGeoCache.set(key, {
      expiresAt: Date.now() + REVERSE_GEO_TTL_MS,
      value,
    });

    return geoJson({ ...value, cached: false });
  } catch {
    clearTimeout(timeoutId);
    return geoJson({ message: "Reverse geocoding unavailable" }, 504);
  }
}
