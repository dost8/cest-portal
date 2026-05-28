"use client";

import { useCallStore } from "@/stores/use-call-store";
import { useCall } from "./call-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/hooks/use-translation";

export function CallOverlay() {
  const {
    status,
    isIncoming,
    caller,
    recipient,
    localStream,
    remoteStream,
    isMuted,
    isVideoOff,
    callType,
  } = useCallStore();
  const { answerCall, rejectCall, endCall, toggleMute, toggleVideo } =
    useCall();
  const { t } = useTranslation();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, status]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, status]);

  if (status === "idle") return null;

  if (isIncoming && status === "ringing") {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="bg-background border rounded-lg p-6 shadow-lg max-w-sm w-full text-center space-y-4 animate-in fade-in zoom-in duration-300">
          <Avatar className="h-24 w-24 mx-auto border-4 border-muted">
            <AvatarImage src={caller?.avatar} />
            <AvatarFallback className="text-2xl">
              {caller?.name?.[0]}
            </AvatarFallback>
          </Avatar>
          <div>
            <h3 className="text-xl font-bold">{caller?.name}</h3>
            <p className="text-muted-foreground">
              {t("chat.incomingCall", { type: callType })}
            </p>
          </div>
          <div className="flex items-center justify-center gap-4 pt-4">
            <Button
              size="lg"
              variant="destructive"
              className="rounded-full h-14 w-14 p-0 bg-red-500 hover:bg-red-600"
              onClick={rejectCall}
            >
              <PhoneOff className="h-6 w-6" />
            </Button>
            <Button
              size="lg"
              variant="default"
              className="rounded-full h-14 w-14 p-0 bg-green-500 hover:bg-green-600"
              onClick={answerCall}
            >
              <Phone className="h-6 w-6" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col">
      {/* Remote Video (Full Screen) */}
      <div className="relative flex-1 bg-zinc-900 overflow-hidden flex items-center justify-center">
        {remoteStream ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="text-center space-y-4">
            <Avatar className="h-32 w-32 mx-auto border-4 border-zinc-700">
              <AvatarImage src={recipient?.avatar || caller?.avatar} />
              <AvatarFallback className="text-4xl bg-zinc-800 text-white">
                {(recipient?.name || caller?.name)?.[0]}
              </AvatarFallback>
            </Avatar>
            <p className="text-zinc-400 text-lg animate-pulse">
              {status === "calling" ? t("chat.calling") : t("chat.connecting")}
            </p>
          </div>
        )}

        {/* Local Video (PiP) */}
        {callType === "video" && (
          <div className="absolute top-4 right-4 w-32 h-48 bg-black rounded-lg overflow-hidden shadow-xl border border-zinc-800">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={cn(
                "w-full h-full object-cover mirror transform scale-x-[-1]",
                isVideoOff && "hidden",
              )}
            />
            {isVideoOff && (
              <div className="w-full h-full flex items-center justify-center bg-zinc-800 text-zinc-500">
                <VideoOff className="h-8 w-8" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="h-24 bg-zinc-900/90 backdrop-blur flex items-center justify-center gap-6 pb-4">
        <Button
          variant={isMuted ? "destructive" : "secondary"}
          size="icon"
          className="h-14 w-14 rounded-full"
          onClick={toggleMute}
        >
          {isMuted ? (
            <MicOff className="h-6 w-6" />
          ) : (
            <Mic className="h-6 w-6" />
          )}
        </Button>

        <Button
          variant="destructive"
          size="icon"
          className="h-16 w-16 rounded-full shadow-lg shadow-red-500/20 bg-red-600 hover:bg-red-700"
          onClick={endCall}
        >
          <PhoneOff className="h-8 w-8" />
        </Button>

        {callType === "video" && (
          <Button
            variant={isVideoOff ? "destructive" : "secondary"}
            size="icon"
            className="h-14 w-14 rounded-full"
            onClick={toggleVideo}
          >
            {isVideoOff ? (
              <VideoOff className="h-6 w-6" />
            ) : (
              <Video className="h-6 w-6" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
