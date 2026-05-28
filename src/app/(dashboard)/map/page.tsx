/** Map Page Component */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { hasPermission } from "@/lib/rbac";
import { Permissions } from "@/config/permissions";
import { MapClientWrapper } from "@/components/map/map-client-wrapper";

interface MapPageProps {
  searchParams?: Promise<{
    lat?: string;
    lng?: string;
  }>;
}

export const metadata = {
  title: "Map",
};

export default async function MapPage({ searchParams }: MapPageProps) {
  const session = await auth();
  if (!session) redirect("/login");
  if (!hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW))
    redirect("/403");

  const role = session.user.role;

  const params = (await searchParams) ?? {};
  const lat = params.lat ? Number(params.lat) : NaN;
  const lng = params.lng ? Number(params.lng) : NaN;
  const initialCenter =
    Number.isFinite(lat) && Number.isFinite(lng)
      ? { latitude: lat, longitude: lng }
      : undefined;

  const canEditGeo =
    hasPermission(session.user as any, Permissions.PROJECT_GEO_VIEW) &&
    hasPermission(session.user as any, Permissions.PROJECT_EDIT);
  const canExportGeo = hasPermission(
    session.user as any,
    Permissions.PROJECT_GEO_VIEW,
  );

  return (
    <MapClientWrapper
      canEditGeo={canEditGeo}
      canExportGeo={canExportGeo}
      role={role}
      initialCenter={initialCenter}
    />
  );
}
