import { auth } from "@/lib/auth";
import { JitsiMeeting } from "@/components/chat/jitsi-meeting";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const metadata = {
  title: "Meeting",
};

interface MeetPageProps {
  params: Promise<{
    roomId: string;
  }>;
  searchParams: Promise<{
    audioOnly?: string;
    initiator?: string;
    conversationId?: string;
  }>;
}

export default async function MeetPage(props: MeetPageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const session = await auth();
  const nonce = (await headers()).get("x-nonce");

  if (!session?.user) {
    redirect("/auth/signin?callbackUrl=/meet/" + params.roomId);
  }

  const conversationId = searchParams.conversationId;

  if (conversationId) {
    const participant = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: session.user.id,
        },
      },
    });

    if (!participant) {
      redirect("/chat?error=access_denied");
    }
  } else {
    // Fallback for older call links that don't include the conversationId yet
    const message = await prisma.message.findFirst({
      where: {
        content: {
          contains: `/meet/${params.roomId}`,
        },
        NOT: {
          content: {
            contains: "Call Ended",
          },
        },
      },
      include: {
        conversation: {
          include: {
            participants: {
              where: {
                userId: session.user.id,
              },
            },
          },
        },
      },
    });

    if (!message || message.conversation.participants.length === 0) {
      redirect("/chat?error=access_denied");
    }
  }

  return (
    <JitsiMeeting
      roomName={params.roomId}
      displayName={session.user.name || "User"}
      avatarUrl={session.user.avatar || undefined}
      isAudioOnly={searchParams.audioOnly === "true"}
      isInitiator={searchParams.initiator === "true"}
      nonce={nonce}
    />
  );
}
