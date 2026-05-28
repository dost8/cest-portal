"use client";

import { TranslationProvider } from "@/components/translation-provider";
import { SessionMonitor } from "@/components/session-monitor";
import { CallProvider } from "@/components/chat/call-provider";
import { ChatMessageSoundListener } from "@/components/chat/chat-message-sound-listener";

export function AuthenticatedProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CallProvider>
      <TranslationProvider>{children}</TranslationProvider>
      <ChatMessageSoundListener />
      <SessionMonitor />
    </CallProvider>
  );
}
