/** [id] Loading Component */
import {
  PageHeaderSkeleton,
  BackButtonSkeleton,
  KpiGridSkeleton,
  DetailSectionSkeleton,
  TabsSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function ProjectDetailLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={4} />
      <TabsSkeleton tabs={4} />
      <DetailSectionSkeleton rows={8} />
      <DetailSectionSkeleton rows={6} />
      <DataTableSkeleton rows={5} columns={3} />
    </div>
  );
}
