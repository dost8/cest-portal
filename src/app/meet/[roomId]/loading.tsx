import { Skeleton } from "@/components/ui/skeleton";

export default function MeetLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="flex items-center gap-3 border-b p-4">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <div className="grid flex-1 gap-4 p-4 md:grid-cols-[1fr_20rem]">
        <Skeleton className="min-h-[24rem] rounded-xl" />
        <div className="hidden space-y-4 md:block">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
