import { Skeleton } from "@/components/ui/skeleton";

export function ChatSidebarSkeleton() {
  return (
    <div className="w-full md:w-80 border-r flex flex-col h-full bg-background">
      <div className="p-4 border-b space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
        <Skeleton className="h-9 w-full rounded-md" />
      </div>

      <div className="flex flex-col gap-1 p-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-8" />
              </div>
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChatWindowSkeleton() {
  return (
    <div className="flex flex-col h-full bg-background">
      <div className="p-4 border-b flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-5 w-32" />
      </div>

      <div className="flex-1 p-4 flex flex-col gap-4 overflow-hidden">
        <div className="flex flex-col gap-2 items-start max-w-[70%]">
          <Skeleton className="h-10 w-32 rounded-lg" />
          <Skeleton className="h-16 w-64 rounded-lg" />
        </div>

        <div className="flex flex-col gap-2 items-end ml-auto max-w-[70%]">
          <Skeleton className="h-12 w-48 rounded-lg" />
        </div>

        <div className="flex flex-col gap-2 items-start max-w-[70%]">
          <Skeleton className="h-24 w-56 rounded-lg" />
        </div>

        <div className="flex flex-col gap-2 items-end ml-auto max-w-[70%]">
          <Skeleton className="h-10 w-40 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      </div>

      <div className="p-4 border-t">
        <Skeleton className="h-10 w-full rounded-md" />
      </div>
    </div>
  );
}
