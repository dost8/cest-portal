import {
  BackButtonSkeleton,
  DataTableSkeleton,
  DetailSectionSkeleton,
  PageHeaderSkeleton,
  TabsSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function TrackingResultLoading() {
  return (
    <div className="relative min-h-screen bg-gray-50/50 px-4 pb-6 pt-20 sm:px-6 lg:px-8">
      <div className="absolute left-4 top-4">
        <BackButtonSkeleton />
      </div>
      <div className="mx-auto max-w-6xl space-y-6">
        <PageHeaderSkeleton />
        <TabsSkeleton tabs={4} />
        <DetailSectionSkeleton rows={6} />
        <DataTableSkeleton rows={6} columns={4} />
      </div>
    </div>
  );
}
