"use client";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Info, MoreHorizontal } from "lucide-react";
import { ChatInfo } from "./chat-info";
import { useTranslation } from "@/hooks/use-translation";

interface Participant {
  user: {
    id: string;
    name: string;
    avatar?: string;
    email: string;
  };
  joinedAt: string;
}

interface ChatDetailsProps {
  conversationId: string;
  participants: Participant[];
  type: "DIRECT" | "GROUP";
  name?: string;
  createdAt: string;
  onUpdate?: () => void;
  onlineUsers?: Set<string>;
}

export function ChatDetails(props: ChatDetailsProps) {
  const { t } = useTranslation();
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon">
          <MoreHorizontal className="h-5 w-5 text-muted-foreground" />
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full p-0 sm:w-[32rem] md:w-[36rem]">
        <SheetHeader className="p-4 border-b">
          <SheetTitle>{t("chat.details")}</SheetTitle>
        </SheetHeader>
        <div className="h-[calc(100%-65px)]">
          <ChatInfo {...props} className="p-4" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
