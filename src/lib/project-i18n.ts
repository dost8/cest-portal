type Translate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

const statusKeyMap: Record<string, string> = {
  ONGOING: "projects.status.ongoing",
  COMPLETED: "projects.status.completed",
  SUSPENDED: "projects.status.suspended",
  TERMINATED: "projects.status.terminated",
  CLEARED: "projects.status.cleared",
  FULLY_LIQUIDATED: "projects.status.fullyLiquidated",
  PARTIALLY_LIQUIDATED: "projects.status.partiallyLiquidated",
  FOR_LIQUIDATION: "projects.status.forLiquidation",
  UNLIQUIDATED: "projects.status.unliquidated",
  DONATED: "projects.status.donated",
  FOR_DONATION: "projects.status.forDonation",
  NOT_APPLICABLE: "projects.status.notApplicable",
};

const projectTypeKeyMap: Record<string, string> = {
  "1": "projects.projectType.community",
  "2": "projects.projectType.province",
  "3": "projects.projectType.region",
  "-": "projects.projectType.notClassified",
};

const geoTagMethodKeyMap: Record<string, string> = {
  GPS_DEVICE: "projects.geoTagMethod.gpsDevice",
  MOBILE_APP: "projects.geoTagMethod.mobileApp",
  GOOGLE_MAPS: "projects.geoTagMethod.googleMaps",
  ESTIMATED: "projects.geoTagMethod.estimated",
  MAP_PIN: "projects.geoTagMethod.mapPin",
  BULK_UPLOAD: "projects.geoTagMethod.bulkUpload",
};

export function translateProjectStatus(
  status: string | null | undefined,
  t: Translate,
) {
  if (!status) return "-";
  return statusKeyMap[status]
    ? t(statusKeyMap[status])
    : status.replace(/_/g, " ");
}

export function translateProjectType(
  code: string | null | undefined,
  fallback: string,
  t: Translate,
) {
  if (!code) return fallback;
  return projectTypeKeyMap[code] ? t(projectTypeKeyMap[code]) : fallback;
}

export function translateGeoTagMethod(
  method: string | null | undefined,
  t: Translate,
) {
  if (!method) return "-";
  return geoTagMethodKeyMap[method]
    ? t(geoTagMethodKeyMap[method])
    : method.replace(/_/g, " ");
}
