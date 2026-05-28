"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const ChatBot = dynamic(
  () =>
    import("@/components/ai-chatbot/chat-bot").then((mod) => ({
      default: mod.ChatBot,
    })),
  {
    ssr: false,
    loading: () => null,
  },
);

export function ChatBotWrapper() {
  const pathname = usePathname();
  const hideOnConfigurationPage = pathname === "/settings";

  if (hideOnConfigurationPage) return null;

  return <ChatBot />;
}
