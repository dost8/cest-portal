"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { logger } from "@/lib/logger";
import { useTranslation } from "@/hooks/use-translation";

const JITSI_DOMAIN = (
  process.env.NEXT_PUBLIC_JITSI_DOMAIN || "meet.jit.si"
)
  .replace(/^https?:\/\//, "")
  .replace(/\/.*$/, "");
const JITSI_EXTERNAL_API_URL = `https://${JITSI_DOMAIN}/external_api.js`;
const TOOLBAR_BUTTONS = [
  "microphone",
  "camera",
  "closedcaptions",
  "desktop",
  "fullscreen",
  "fodeviceselection",
  "hangup",
  "profile",
  "chat",
  "settings",
  "raisehand",
  "videoquality",
  "filmstrip",
  "stats",
  "shortcuts",
  "tileview",
  "videobackgroundblur",
];

interface JitsiMeetingProps {
  roomName: string;
  displayName: string;
  avatarUrl?: string;
  isAudioOnly?: boolean;
  isInitiator?: boolean;
  nonce?: string | null;
}

export function JitsiMeeting({
  roomName,
  displayName,
  avatarUrl,
  isAudioOnly,
  isInitiator,
  nonce,
}: JitsiMeetingProps) {
  const { t } = useTranslation();
  const jitsiContainerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const apiRef = useRef<any>(null);

  const handleJitsiLoad = () => {
    setLoading(false);
    if (!window.JitsiMeetExternalAPI) return;

    const options = {
      roomName: roomName,
      width: "100%",
      height: "100%",
      parentNode: jitsiContainerRef.current,
      configOverwrite: {
        disableDeepLinking: true,
        disableInviteFunctions: true,
        enableWelcomePage: false,
        hideConferenceSubject: true,
        notifications: [],
        startWithVideoMuted: isAudioOnly,
        prejoinPageEnabled: false,
      },
      interfaceConfigOverwrite: {
        DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
        TOOLBAR_BUTTONS,
      },
      userInfo: {
        displayName: displayName,
        avatarUrl: avatarUrl,
      },
    };

    const api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, options);
    apiRef.current = api;

    api.addEventListeners({
      videoConferenceLeft: handleHangup,
      readyToClose: handleHangup,
    });
  };

  const handleHangup = async () => {
    if (isInitiator) {
      try {
        // Use the raw roomName as the ID
        await fetch("/api/chat/messages/end-call", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roomId: roomName }),
          keepalive: true,
        });
      } catch (error) {
        logger.error("Failed to end call:", error);
      }
    }

    // Attempt to close the window
    window.close();

    // If window didn't close (e.g. not opened by script), redirect
    if (!window.closed) {
      router.push("/chat");
    }
  };

  // Attempt to handle tab close
  useEffect(() => {
    const handleUnload = () => {
      if (isInitiator) {
        // We use navigator.sendBeacon or fetch with keepalive for reliability on unload
        const data = JSON.stringify({ roomId: roomName });
        const blob = new Blob([data], { type: "application/json" });
        navigator.sendBeacon("/api/chat/messages/end-call", blob);
      }
    };

    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [isInitiator, roomName]);

  return (
    <div className="flex flex-col h-screen w-full bg-black">
      <Script
        src={JITSI_EXTERNAL_API_URL}
        onLoad={handleJitsiLoad}
        nonce={nonce ?? undefined}
      />

      {loading && (
        <div className="flex-1 flex items-center justify-center text-white">
          <Loader2 className="h-8 w-8 animate-spin mr-2" />
          <span>{t("chat.loadingSecureMeeting")}</span>
        </div>
      )}

      <div ref={jitsiContainerRef} className="flex-1 w-full h-full" />
    </div>
  );
}

// Add type definition for Jitsi
declare global {
  interface Window {
    JitsiMeetExternalAPI: any;
  }
}
