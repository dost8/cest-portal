import {
  ChatSidebarSkeleton,
  ChatWindowSkeleton,
} from "@/components/chat/skeletons";

export default function ChatLoading() {
  return (
    <div className="flex h-[calc(100vh-3.75rem-2rem)] overflow-hidden rounded-xl border bg-background">
      <div className="hidden md:block">
        <ChatSidebarSkeleton />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <ChatWindowSkeleton />
      </div>
    </div>
  );
}
