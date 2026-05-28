/** [id] Loading Component */
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeaderSkeleton,
  BackButtonSkeleton,
  KpiGridSkeleton,
  DetailSectionSkeleton,
  TabsSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function UserProfileLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <div className="flex items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
      <KpiGridSkeleton count={4} />
      <TabsSkeleton tabs={3} />
      <DetailSectionSkeleton rows={6} />
      <DataTableSkeleton rows={5} columns={3} />
    </div>
  );
}
