import { Skeleton } from "@/components/ui/skeleton";

export default function ForbiddenLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="flex w-full max-w-md flex-col items-center space-y-4 text-center">
        <Skeleton className="h-16 w-16 rounded-full" />
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-10 w-44 rounded-md" />
      </div>
    </div>
  );
}
