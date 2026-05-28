"use client";

import { createContext, useContext, type ReactNode } from "react";
import { CallType } from "@/stores/use-call-store";
import { logger } from "@/lib/logger";

export interface CallContextType {
  startCall: (
    recipientId: string,
    conversationId: string,
    recipientName: string,
    recipientAvatar?: string,
    type?: CallType,
  ) => Promise<void>;
  answerCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleVideo: () => void;
}

export const CallContext = createContext<CallContextType | null>(null);

export function useCall() {
  const context = useContext(CallContext);
  if (!context) throw new Error("useCall must be used within a CallProvider");
  return context;
}

export function CallProvider({ children }: { children: ReactNode }) {
  const startCall = async (
    recipientId: string,
    conversationId: string,
    recipientName: string,
    recipientAvatar?: string,
    type: CallType = "video",
  ) => {
    // For now, we'll use Jitsi Meet for a reliable, production-ready calling experience without complex WebRTC signaling
    const roomName = `cest-portal-${conversationId}-${Date.now().toString().slice(-6)}`;
    const meetUrl = `/meet/${roomName}?audioOnly=${type === "audio"}&conversationId=${conversationId}`;

    // Open meeting first to avoid popup blocker issues
    const newWindow = window.open(`${meetUrl}&initiator=true`, "_blank");

    // Send invitation message
    try {
      // We must ensure the message content matches the regex in MessageItem
      // Regex: /(?:Started a (?:video|audio) call\. Join here|Join (?:here|call|the group call)): (https:\/\/meet\.jit\.si\/[^\s]+)/i
      const content = `Started a ${type} call. Join here: ${meetUrl}`;

      await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          content,
          attachments: [],
        }),
      });
    } catch (e) {
      logger.error("Failed to send call invite", e);
    }
  };

  const answerCall = async () => {
    // Not needed for Jitsi approach as users click the link
  };

  const rejectCall = () => {
    // Not needed
  };

  const endCall = () => {
    // Users close the window
  };

  const toggleMute = () => {};
  const toggleVideo = () => {};

  return (
    <CallContext.Provider
      value={{
        startCall,
        answerCall,
        rejectCall,
        endCall,
        toggleMute,
        toggleVideo,
      }}
    >
      {children}
    </CallContext.Provider>
  );
}
