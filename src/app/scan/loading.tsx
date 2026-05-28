import { Skeleton } from "@/components/ui/skeleton";

export default function ScanLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-black">
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between bg-black/50 p-4">
        <Skeleton className="h-10 w-10 rounded-md bg-white/20" />
        <Skeleton className="h-5 w-32 bg-white/20" />
        <div className="w-10" />
      </div>
      <div className="flex flex-1 items-center justify-center p-6">
        <Skeleton className="aspect-square w-full max-w-sm rounded-2xl bg-white/20" />
      </div>
    </div>
  );
}
