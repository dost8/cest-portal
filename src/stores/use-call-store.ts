import { create } from "zustand";

export type CallStatus =
  | "idle"
  | "calling"
  | "ringing"
  | "connected"
  | "ended"
  | "rejected"
  | "busy";
export type CallType = "video" | "audio";

interface CallState {
  status: CallStatus;
  isIncoming: boolean;
  callId: string | null;
  conversationId: string | null;
  caller: { id: string; name: string; avatar?: string } | null;
  recipient: { id: string; name: string; avatar?: string } | null;
  callType: CallType;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  offer: RTCSessionDescriptionInit | null;
  isMuted: boolean;
  isVideoOff: boolean;

  setCallState: (data: Partial<CallState>) => void;
  resetCall: () => void;
}

export const useCallStore = create<CallState>((set) => ({
  status: "idle",
  isIncoming: false,
  callId: null,
  conversationId: null,
  caller: null,
  recipient: null,
  callType: "video",
  localStream: null,
  remoteStream: null,
  offer: null,
  isMuted: false,
  isVideoOff: false,

  setCallState: (data) => set((state) => ({ ...state, ...data })),
  resetCall: () =>
    set({
      status: "idle",
      isIncoming: false,
      callId: null,
      conversationId: null,
      caller: null,
      recipient: null,
      callType: "video",
      localStream: null,
      remoteStream: null,
      offer: null,
      isMuted: false,
      isVideoOff: false,
    }),
}));
