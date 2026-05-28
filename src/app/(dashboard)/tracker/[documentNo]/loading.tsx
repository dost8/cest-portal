/** [documentNo] Loading Component */
import {
  PageHeaderSkeleton,
  BackButtonSkeleton,
  DetailSectionSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function TrackerDetailLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <PageHeaderSkeleton />
      <DetailSectionSkeleton rows={6} />
      <DataTableSkeleton rows={5} columns={4} />
    </div>
  );
}
