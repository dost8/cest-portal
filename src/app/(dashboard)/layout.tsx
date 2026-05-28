/**
 * Main Dashboard Layout
 *
 * Provides the persistent shell for authenticated pages:
 * - Top Navbar (Branding, User Menu, Theme Toggle)
 * - Sidebar Navigation (Role-based links)
 * - Main Content Area (Responsive padding)
 * - AI Chatbot Integration (Global access)
 */
import { after } from "next/server";
import { SessionProvider } from "next-auth/react";
import { Navbar } from "@/components/navbar";
import { Sidebar } from "@/components/sidebar";
import { ChatBotWrapper } from "@/components/ai-chatbot/chat-bot-wrapper";
import { AuthenticatedProviders } from "@/components/authenticated-providers";
import { autoUpdateProjectStatuses } from "@/lib/auto-status";
import { getRequiredSession } from "@/lib/required-session";
import { Permissions } from "@/config/permissions";
import { hasPermission } from "@/lib/rbac";
import { isMaintenanceModeEnabled } from "@/lib/system-settings";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getRequiredSession();
  const maintenanceModeEnabled = await isMaintenanceModeEnabled();
  const canBypassMaintenance = hasPermission(
    session.user as any,
    Permissions.SETTINGS_MANAGE,
  );

  after(async () => {
    await autoUpdateProjectStatuses();
  });

  if (maintenanceModeEnabled && !canBypassMaintenance) {
    redirect("/maintenance");
  }

  return (
    <SessionProvider
      session={session}
      refetchInterval={5}
      refetchOnWindowFocus
      refetchWhenOffline={false}
    >
      <AuthenticatedProviders>
        <div className="min-h-screen bg-background">
          <Navbar />
          <Sidebar
            userRole={session.user.role}
            userPermissions={session.user.permissions}
            permissionsFromRoleProfile={session.user.permissionsFromRoleProfile}
          />
          {/* Main content area adjusted for fixed sidebar/header */}
          <main className="min-h-screen min-w-0 pt-[3.75rem] lg:pl-64">
            <div className="w-full min-w-0 max-w-full p-2 sm:p-4 lg:p-6">
              {children}
            </div>
          </main>
          <ChatBotWrapper />
        </div>
      </AuthenticatedProviders>
    </SessionProvider>
  );
}
