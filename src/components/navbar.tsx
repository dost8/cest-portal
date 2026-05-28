/**
 * Top Navigation Bar
 *
 * Persistent header containing:
 * - Sidebar toggle (mobile)
 * - Branding/Logos
 * - Language switcher
 * - Theme toggle
 * - User profile menu & logout
 */
"use client";

import { useCallback, useSyncExternalStore } from "react";
// ... existing imports
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebarStore } from "@/lib/store";
import { roleLabels } from "@/lib/types";
import {
  Menu,
  LogOut,
  User,
  Sun,
  Moon,
  Languages,
  MessageSquare,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "@/hooks/use-translation";
import { LOCALE_LABELS, Locale } from "@/lib/translations";
import { Badge } from "@/components/ui/badge";
import { useUnreadChatCount } from "@/hooks/use-unread-chat-count";
import { NotificationBell } from "@/components/notifications/notification-bell";

export function Navbar() {
  const { data: session } = useSession();
  const router = useRouter();
  const toggle = useSidebarStore((s) => s.toggle);
  const { theme, setTheme } = useTheme();
  const { t, locale, setLocale } = useTranslation();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const unreadCount = useUnreadChatCount();

  const saveProfilePreferences = useCallback(
    (updates: { theme?: string; language?: Locale }) => {
      if (!session?.user?.id) return;

      void fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      }).catch(() => {});
    },
    [session?.user?.id],
  );

  const cycleTheme = () => {
    // Toggles between light and dark modes
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    saveProfilePreferences({ theme: nextTheme });
  };

  const handleLocaleChange = (nextLocale: Locale) => {
    setLocale(nextLocale);
    saveProfilePreferences({ language: nextLocale });
  };

  const initials =
    session?.user?.name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "U"; // Generates user initials for avatar fallback
  const navbarAvatarSrc = session?.user?.avatar?.trim()
    ? session.user.avatar
    : undefined;

  return (
    <header className="fixed top-0 left-0 right-0 w-full z-50">
      <div className="flex h-14 min-w-0 items-center gap-1.5 border-b border-border bg-card/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-card/85 sm:gap-4 sm:px-4 lg:px-6">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          className="lg:hidden text-foreground/70 hover:bg-primary/10 hover:text-primary flex-shrink-0"
          aria-label={t("nav.toggle")}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <img
            src="/cest_logo.png"
            alt={t("nav.cestLogo")}
            className="rounded flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9"
          />
          <img
            src="/logo_cover.png"
            alt={t("nav.dostLogo")}
            className="rounded flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9"
          />
          <div className="hidden sm:flex flex-col leading-tight min-w-0">
            <span className="text-foreground font-bold text-sm tracking-wide truncate">
              {t("nav.portalName")}
            </span>
            <span className="text-foreground/50 text-[10px] tracking-wider uppercase">
              {t("nav.region")}
            </span>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-2">
          {/* Language Switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 sm:h-9 sm:w-9 text-foreground/70 hover:bg-primary/10 hover:text-primary"
                aria-label={t("nav.switchLanguage")}
              >
                <Languages className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel>{t("preferences.language")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {(Object.keys(LOCALE_LABELS) as Locale[]).map((loc) => (
                <DropdownMenuItem
                  key={loc}
                  className={`cursor-pointer ${locale === loc ? "bg-primary/10 font-bold text-primary" : ""}`}
                  onClick={() => handleLocaleChange(loc)}
                >
                  {LOCALE_LABELS[loc]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Chat Icon with Badge */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push("/chat")}
            className="relative h-8 w-8 overflow-visible text-foreground/70 hover:bg-primary/10 hover:text-primary sm:h-9 sm:w-9"
            aria-label={t("nav.chat")}
          >
            <MessageSquare className="h-4 w-4" />
            {unreadCount > 0 && (
              <Badge className="pointer-events-none absolute -right-1 -top-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground shadow-sm">
                {unreadCount > 99 ? "99+" : unreadCount}
              </Badge>
            )}
          </Button>

          <NotificationBell />

          <Button
            variant="ghost"
            size="icon"
            onClick={cycleTheme}
            className="h-8 w-8 sm:h-9 sm:w-9 text-foreground/70 hover:bg-primary/10 hover:text-primary"
            aria-label={t("nav.toggleTheme")}
            suppressHydrationWarning
          >
            {mounted && theme === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </Button>
          <div className="hidden sm:flex flex-col items-end leading-tight min-w-0">
            <span className="text-foreground text-xs font-medium truncate max-w-[120px] lg:max-w-[200px]">
              {session?.user?.name}
            </span>
            <span className="text-primary text-[10px] font-semibold">
              {roleLabels[session?.user?.role || ""] || session?.user?.role}
            </span>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="relative h-9 w-9 rounded-full hover:bg-primary/10"
              >
                <Avatar className="h-9 w-9">
                  {navbarAvatarSrc ? (
                    <AvatarImage
                      src={navbarAvatarSrc}
                      alt={session?.user?.name || ""}
                    />
                  ) : null}
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 max-w-[calc(100vw-1rem)]"
            >
              <DropdownMenuLabel>
                <div className="flex min-w-0 flex-col space-y-1">
                  <p className="truncate text-sm font-medium">
                    {session?.user?.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {session?.user?.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {roleLabels[session?.user?.role || ""] ||
                      session?.user?.role}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => router.push("/profile")}
              >
                <User className="mr-2 h-4 w-4" />
                {t("nav.profile")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-destructive"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t("nav.logout")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="h-1 bg-primary" />
    </header>
  );
}
