import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getAuthRuntimeSettings } from "@/lib/system-settings";
import { redirect } from "next/navigation";

interface LoginPageProps {
  searchParams?: Promise<{ callbackUrl?: string | string[] }>;
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Login",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { loginPinEnabled, maintenanceModeEnabled } =
    await getAuthRuntimeSettings();
  const query = await searchParams;
  const callbackUrl = Array.isArray(query?.callbackUrl)
    ? query?.callbackUrl[0]
    : query?.callbackUrl;
  const maintenanceBypassRequested =
    callbackUrl === "/settings" ||
    Boolean(callbackUrl?.startsWith("/settings?"));

  if (maintenanceModeEnabled && !maintenanceBypassRequested) {
    redirect("/maintenance");
  }

  return (
    <AuthShell>
      <Suspense fallback={null}>
        <LoginForm loginPinEnabled={loginPinEnabled} />
      </Suspense>
    </AuthShell>
  );
}
