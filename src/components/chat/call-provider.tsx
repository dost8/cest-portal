"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { supabaseClient } from "@/lib/supabase-client";
import { useCallStore, CallType } from "@/stores/use-call-store";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/use-translation";
import { RealtimeChannel } from "@supabase/supabase-js";
import { CallContext } from "./call-context";
import { CallOverlay } from "./call-overlay";
import { logger } from "@/lib/logger";
import {
  initializeChatSounds,
  playChatSound,
  stopChatSound,
} from "@/lib/chat-sounds";

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const { toast } = useToast();
  const { t } = useTranslation();
  const { callId, setCallState, resetCall } = useCallStore();

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const signalChannelRef = useRef<RealtimeChannel | null>(null);
  const userChannelRef = useRef<RealtimeChannel | null>(null);
  const ringtoneAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopRingtone = useCallback(() => {
    stopChatSound(ringtoneAudioRef.current);
    ringtoneAudioRef.current = null;
  }, []);

  const cleanupCall = useCallback(() => {
    stopRingtone();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (signalChannelRef.current) {
      supabaseClient.removeChannel(signalChannelRef.current);
      signalChannelRef.current = null;
    }
    remoteStreamRef.current = null;
    resetCall();
  }, [resetCall, stopRingtone]);

  // Clean up on unmount
  useEffect(() => {
    initializeChatSounds();

    return () => {
      cleanupCall();
      if (userChannelRef.current)
        supabaseClient.removeChannel(userChannelRef.current);
    };
  }, [cleanupCall]);

  // Subscribe to user's private channel for incoming calls
  useEffect(() => {
    if (!session?.user?.id) return;

    // Use a fixed channel name for the user
    const channelName = `user:${session.user.id}`;
    const channel = supabaseClient.channel(channelName);

    channel
      .on("broadcast", { event: "incoming-call" }, (payload) => {
        const {
          callId: incomingCallId,
          conversationId,
          caller: incomingCaller,
          type,
          offer: incomingOffer,
        } = payload.payload;

        if (useCallStore.getState().status !== "idle") {
          // Already in a call
          // Ideally send a 'busy' signal back
          return;
        }

        setCallState({
          status: "ringing",
          isIncoming: true,
          callId: incomingCallId,
          conversationId,
          caller: incomingCaller,
          callType: type || "video",
          offer: incomingOffer,
        });

        stopRingtone();
        ringtoneAudioRef.current = playChatSound("ringtone", {
          loop: true,
          volume: 1,
        });
      })
      .subscribe();

    userChannelRef.current = channel;

    return () => {
      if (userChannelRef.current)
        supabaseClient.removeChannel(userChannelRef.current);
    };
  }, [session?.user?.id, setCallState, stopRingtone]);

  // Subscribe to call channel when callId is set
  useEffect(() => {
    if (!callId) return;

    const channel = supabaseClient.channel(`call:${callId}`);

    channel
      .on("broadcast", { event: "call-answer" }, async (payload) => {
        if (
          useCallStore.getState().status === "calling" &&
          peerConnectionRef.current
        ) {
          const { answer } = payload.payload;
          try {
            await peerConnectionRef.current.setRemoteDescription(
              new RTCSessionDescription(answer),
            );
            setCallState({ status: "connected" });
            playChatSound("callStart");
          } catch (e) {
            logger.error("Error setting remote description (answer)", e);
          }
        }
      })
      .on("broadcast", { event: "ice-candidate" }, async (payload) => {
        if (peerConnectionRef.current) {
          const { candidate } = payload.payload;
          try {
            if (candidate) {
              await peerConnectionRef.current.addIceCandidate(
                new RTCIceCandidate(candidate),
              );
            }
          } catch (e) {
            logger.error("Error adding ice candidate", e);
          }
        }
      })
      .on("broadcast", { event: "call-end" }, () => {
        cleanupCall();
        playChatSound("callEnded");
        toast({
          title: t("chat.callEnded"),
          description: t("chat.callEndedDescription"),
        });
      })
      .on("broadcast", { event: "call-reject" }, () => {
        cleanupCall();
        playChatSound("callEnded");
        toast({
          title: t("chat.callRejected"),
          description: t("chat.callRejectedDescription"),
        });
      })
      .subscribe();

    signalChannelRef.current = channel;

    return () => {
      if (signalChannelRef.current)
        supabaseClient.removeChannel(signalChannelRef.current);
    };
  }, [callId, cleanupCall, setCallState, toast]); // Re-subscribe if callId changes

  const createPeerConnection = async () => {
    // Fetch ICE servers from our API
    let iceServers: RTCIceServer[] = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:global.stun.twilio.com:3478" },
    ];

    try {
      const response = await fetch("/api/chat/ice-servers");
      if (response.ok) {
        const servers = await response.json();
        if (Array.isArray(servers) && servers.length > 0) {
          iceServers = servers;
        }
      }
    } catch (e) {
      logger.error(
        "Failed to fetch ICE servers, falling back to public STUN",
        e,
      );
    }

    const pc = new RTCPeerConnection({
      iceServers,
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && useCallStore.getState().callId) {
        signalChannelRef.current?.send({
          type: "broadcast",
          event: "ice-candidate",
          payload: { candidate: event.candidate },
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      remoteStreamRef.current = stream;
      setCallState({ remoteStream: stream });
    };

    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === "disconnected" ||
        pc.connectionState === "failed" ||
        pc.connectionState === "closed"
      ) {
        // Handle disconnect
      }
    };

    return pc;
  };

  const startCall = async (
    recipientId: string,
    conversationId: string,
    recipientName: string,
    recipientAvatar?: string,
    type: CallType = "video",
  ) => {
    if (!session?.user) return;

    const newCallId = crypto.randomUUID();

    // Set local state
    setCallState({
      status: "calling",
      callId: newCallId,
      conversationId,
      recipient: {
        id: recipientId,
        name: recipientName,
        avatar: recipientAvatar,
      },
      callType: type,
      isIncoming: false,
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: type === "video",
        audio: true,
      });
      localStreamRef.current = stream;
      setCallState({ localStream: stream });

      const pc = await createPeerConnection();
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      peerConnectionRef.current = pc;

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Send invite via User Channel
      const userChannel = supabaseClient.channel(`user:${recipientId}`);
      userChannel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          userChannel.send({
            type: "broadcast",
            event: "incoming-call",
            payload: {
              callId: newCallId,
              conversationId,
              caller: {
                id: session.user.id,
                name: session.user.name,
                avatar: session.user.avatar,
              },
              type,
              offer, // Include offer in invite
            },
          });

          // Clean up this temporary channel after a delay
          setTimeout(() => supabaseClient.removeChannel(userChannel), 5000);
        }
      });
    } catch (err) {
      logger.error("Error starting call:", err);
      cleanupCall();
      toast({
        title: t("common.unexpectedError"),
        description: t("chat.mediaAccessFailed"),
        variant: "destructive",
      });
    }
  };

  const answerCall = async () => {
    const currentOffer = useCallStore.getState().offer;
    const currentCallId = useCallStore.getState().callId;
    const currentCallType = useCallStore.getState().callType;

    if (!currentCallId || !currentOffer) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: currentCallType === "video",
        audio: true,
      });
      localStreamRef.current = stream;
      stopRingtone();
      setCallState({ status: "connected", localStream: stream });
      playChatSound("callStart");

      const pc = await createPeerConnection();
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      peerConnectionRef.current = pc;

      // Set remote description (Offer)
      await pc.setRemoteDescription(new RTCSessionDescription(currentOffer));

      // Build the answer.
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Subscribe before broadcasting the answer.
      if (!signalChannelRef.current) {
        const channel = supabaseClient.channel(`call:${currentCallId}`);
        channel.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            channel.send({
              type: "broadcast",
              event: "call-answer",
              payload: { answer },
            });
            signalChannelRef.current = channel;
          }
        });
      } else {
        signalChannelRef.current.send({
          type: "broadcast",
          event: "call-answer",
          payload: { answer },
        });
      }
    } catch (err) {
      logger.error("Error answering call:", err);
      cleanupCall();
      toast({
        title: t("common.unexpectedError"),
        description: t("chat.answerCallFailed"),
        variant: "destructive",
      });
    }
  };

  const rejectCall = () => {
    const currentCallId = useCallStore.getState().callId;
    if (currentCallId) {
      const channel = supabaseClient.channel(`call:${currentCallId}`);
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          channel.send({
            type: "broadcast",
            event: "call-reject",
            payload: {},
          });
          setTimeout(() => supabaseClient.removeChannel(channel), 1000);
        }
      });
    }
    cleanupCall();
    playChatSound("callEnded");
  };

  const endCall = () => {
    const currentCallId = useCallStore.getState().callId;
    if (currentCallId) {
      signalChannelRef.current?.send({
        type: "broadcast",
        event: "call-end",
        payload: {},
      });
    }
    cleanupCall();
    playChatSound("callEnded");
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      localStreamRef.current
        .getAudioTracks()
        .forEach((track) => (track.enabled = !useCallStore.getState().isMuted)); // Toggle
      setCallState({ isMuted: !useCallStore.getState().isMuted });
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      localStreamRef.current
        .getVideoTracks()
        .forEach(
          (track) => (track.enabled = !useCallStore.getState().isVideoOff),
        ); // Toggle
      setCallState({ isVideoOff: !useCallStore.getState().isVideoOff });
    }
  };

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
      <CallOverlay />
    </CallContext.Provider>
  );
}
