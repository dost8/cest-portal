/** Province summary Loading Component */
import {
  PageHeaderSkeleton,
  KpiGridSkeleton,
  ToolbarSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function ProvinceSummaryLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={4} />
      <ToolbarSkeleton />
      <DataTableSkeleton rows={8} columns={6} />
    </div>
  );
}
