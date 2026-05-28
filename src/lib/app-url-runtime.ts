import { getSystemSettingValues } from "@/lib/system-settings";

export async function getAppBaseUrlAsync(): Promise<string> {
  const settings = await getSystemSettingValues([
    "AUTH_URL",
    "NEXTAUTH_URL",
    "NEXT_PUBLIC_BASE_URL",
  ]);
  const baseUrl =
    settings.AUTH_URL ||
    settings.NEXTAUTH_URL ||
    settings.NEXT_PUBLIC_BASE_URL ||
    "http://localhost:3000";

  return baseUrl.replace(/\/+$/, "");
}
